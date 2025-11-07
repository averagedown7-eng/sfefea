import type { Logger } from 'pino';
import { EventEmitter } from 'events';
import type { ParadexWebSocketClient } from '../ws/client.js';
import type { TradingClient } from '../rest/trading.js';
import type { AccountClient } from '../rest/account.js';
import type { GoogleSheetsClient } from '../sheets/client.js';
import type { DiscordWebhook } from '../discord/webhook.js';
import { AveragingDownStrategy } from './strategy/averaging_down.js';
import { TrailingTakeProfit } from './strategy/trailing_tp.js';
import { RiskControls } from './risk/risk_controls.js';
import { OrderGate } from '../utils/order_gate.js';
import { generateClientOrderId } from '../utils/idempotency.js';
import { calculatePnL, calculatePnLPercentage } from '../utils/math.js';
import type { StrategyState } from './strategy/types.js';
import type { StrategyConfig, CycleState, BackupState, TradeHistory } from '../sheets/types.js';
import type { BBOMessage, PositionMessage, FillMessage } from '../ws/types.js';

export class TradingEngine extends EventEmitter {
  private state: StrategyState;
  private config: StrategyConfig | null = null;
  private currentPrice = 0;
  private hasOpenPosition = false;
  private isReconnecting = false;
  private averagingStrategy: AveragingDownStrategy | null = null;
  private trailingStrategy: TrailingTakeProfit | null = null;
  private riskControls: RiskControls;
  private orderGate: OrderGate;

  constructor(
    private readonly wsClient: ParadexWebSocketClient,
    private readonly tradingClient: TradingClient,
    private readonly accountClient: AccountClient,
    private readonly sheetsClient: GoogleSheetsClient,
    private readonly discordWebhook: DiscordWebhook,
    private readonly symbol: string,
    private readonly logger: Logger
  ) {
    super();
    
    this.state = {
      currentRound: 0,
      currentTier: 1,
      entryPrices: [],
      entrySizes: [],
      averagePrice: 0,
      totalSize: 0,
      lastBuyPrice: 0,
      trailingActive: false,
      peakPrice: 0,
      cycleStartTime: Date.now(),
    };

    this.riskControls = new RiskControls(logger);
    this.orderGate = new OrderGate();
  }

  async initialize(): Promise<void> {
    this.logger.info('Initializing Trading Engine');

    await this.loadConfiguration();
    await this.reconcilePosition();
    
    this.setupEventListeners();

    this.logger.info('Trading Engine initialized successfully');
  }

  private async loadConfiguration(): Promise<void> {
    this.logger.info('Loading strategy configuration from Google Sheets');
    
    this.config = await this.sheetsClient.readStrategyConfig();
    
    if (!this.config) {
      throw new Error('Failed to load strategy configuration');
    }

    this.logger.info({ config: this.config }, 'Strategy configuration loaded');

    this.averagingStrategy = new AveragingDownStrategy(this.config, this.logger);
    this.trailingStrategy = new TrailingTakeProfit(this.config, this.logger);

    const savedState = await this.sheetsClient.readCycleState();
    if (savedState && savedState.totalSize > 0) {
      this.logger.info({ savedState }, 'Restoring saved cycle state');
      this.state = {
        currentRound: savedState.currentRound,
        currentTier: savedState.currentTier,
        entryPrices: savedState.entryPrices ? JSON.parse(savedState.entryPrices) : [],
        entrySizes: savedState.entrySizes ? JSON.parse(savedState.entrySizes) : [],
        averagePrice: savedState.averagePrice,
        totalSize: savedState.totalSize,
        lastBuyPrice: savedState.lastBuyPrice,
        trailingActive: savedState.trailingActive,
        peakPrice: savedState.peakPrice,
        cycleStartTime: Date.now(),
      };
      this.hasOpenPosition = true;
    }
  }

  private async reconcilePosition(): Promise<void> {
    this.logger.info('Reconciling position with exchange');

    try {
      const position = await this.accountClient.getPosition(this.symbol);
      
      if (position && parseFloat(position.size) > 0) {
        this.hasOpenPosition = true;
        this.logger.info({ position }, 'Open position found');
      } else {
        this.hasOpenPosition = false;
        this.logger.info('No open position');
      }
    } catch (error) {
      this.logger.error({ error }, 'Failed to reconcile position');
      throw error;
    }
  }

  private setupEventListeners(): void {
    this.wsClient.on('bbo', (msg: BBOMessage) => this.handleBBO(msg));
    this.wsClient.on('fill', (msg: FillMessage) => this.handleFill(msg));
    this.wsClient.on('position', (msg: PositionMessage) => this.handlePosition(msg));
    this.wsClient.on('disconnected', () => this.handleDisconnect());
    this.wsClient.on('connected', () => this.handleReconnect());

    this.logger.info('Event listeners registered');
  }

  private async handleBBO(msg: BBOMessage): Promise<void> {
    const bid = parseFloat(msg.data.best_bid);
    const ask = parseFloat(msg.data.best_ask);
    this.currentPrice = (bid + ask) / 2;

    await this.evaluateStrategy();
  }

  private async handleFill(msg: FillMessage): Promise<void> {
    this.logger.info({ fill: msg.data }, 'Fill received');
  }

  private async handlePosition(msg: PositionMessage): Promise<void> {
    const size = parseFloat(msg.data.size);
    this.hasOpenPosition = size > 0;
    this.logger.debug({ position: msg.data }, 'Position update received');
  }

  private handleDisconnect(): void {
    this.logger.warn('WebSocket disconnected');
    this.isReconnecting = true;
  }

  private async handleReconnect(): Promise<void> {
    this.logger.info('WebSocket reconnected, reconciling position');
    this.isReconnecting = false;
    await this.reconcilePosition();
  }

  private async evaluateStrategy(): Promise<void> {
    if (!this.config || !this.averagingStrategy || !this.trailingStrategy) {
      return;
    }

    if (!this.riskControls.shouldAllowTrade(this.orderGate.getPendingCount() > 0, this.isReconnecting)) {
      return;
    }

    if (!this.hasOpenPosition) {
      const result = this.averagingStrategy.shouldExecuteRound0(this.hasOpenPosition, 10000);
      if (result.shouldTrigger) {
        await this.executeRound0();
      }
      return;
    }

    const fixedTPResult = this.trailingStrategy.shouldExecuteFixedTP(this.state, this.currentPrice);
    if (fixedTPResult.shouldTrigger) {
      await this.executeFixedTP();
      return;
    }

    const trailingActivateResult = this.trailingStrategy.shouldActivateTrailing(this.state, this.currentPrice);
    if (trailingActivateResult.shouldTrigger) {
      await this.activateTrailing();
    }

    if (this.state.trailingActive) {
      this.state = this.trailingStrategy.updatePeakPrice(this.state, this.currentPrice);
      
      const trailingStopResult = this.trailingStrategy.shouldExecuteTrailingStop(this.state, this.currentPrice);
      if (trailingStopResult.shouldTrigger) {
        await this.executeTrailingStop();
        return;
      }
    }

    const avgResult = this.averagingStrategy.shouldExecuteAveragingRound(this.state, this.currentPrice);
    if (avgResult.shouldTrigger) {
      await this.executeAveragingRound();
    }

    await this.updateSheets();
  }

  private async executeRound0(): Promise<void> {
    this.logger.info('Executing Round 0 - Initial entry');

    if (!this.averagingStrategy) return;

    const size = this.averagingStrategy.calculateRound0Size(10000);
    
    if (!this.riskControls.validateOrderSize(size)) {
      return;
    }

    await this.executeBuy(size, 0);
  }

  private async executeAveragingRound(): Promise<void> {
    this.logger.info({ round: this.state.currentRound + 1 }, 'Executing averaging round');

    if (!this.averagingStrategy) return;

    const size = this.averagingStrategy.calculateNextRoundSize(this.state);
    
    if (!this.riskControls.validateOrderSize(size)) {
      return;
    }

    await this.executeBuy(size, this.state.currentRound);
  }

  private async executeBuy(size: number, round: number): Promise<void> {
    const clientOrderId = generateClientOrderId({
      symbol: this.symbol,
      side: 'BUY',
      size,
      timestamp: Date.now(),
      round,
    });

    if (!this.orderGate.canSubmitOrder(clientOrderId)) {
      this.logger.warn({ clientOrderId }, 'Order already pending or recently submitted');
      return;
    }

    this.orderGate.markOrderPending(clientOrderId);

    try {
      const order = await this.tradingClient.submitOrder({
        market: this.symbol,
        side: 'BUY',
        type: 'MARKET',
        size: size.toString(),
        client_order_id: clientOrderId,
      });

      this.logger.info({ order }, 'Buy order submitted');

      if (this.averagingStrategy) {
        this.state = this.averagingStrategy.updateStateAfterBuy(
          this.state,
          this.currentPrice,
          size
        );
        this.hasOpenPosition = true;

        await this.discordWebhook.sendEmbed(
          this.discordWebhook.createRoundExecutedEmbed({
            symbol: this.symbol,
            round: this.state.currentRound,
            tier: this.state.currentTier,
            price: this.currentPrice,
            size,
            avgPrice: this.state.averagePrice,
            totalSize: this.state.totalSize,
          })
        );
      }

      this.orderGate.markOrderComplete(clientOrderId);
    } catch (error) {
      this.logger.error({ error }, 'Failed to execute buy order');
      this.orderGate.markOrderComplete(clientOrderId);
    }
  }

  private async executeFixedTP(): Promise<void> {
    this.logger.info('Executing Fixed Take Profit');
    await this.closePosition('FIXED_TP');
  }

  private async activateTrailing(): Promise<void> {
    this.logger.info('Activating Trailing Take Profit');

    if (!this.trailingStrategy) return;

    this.state = this.trailingStrategy.activateTrailing(this.state, this.currentPrice);

    await this.discordWebhook.sendEmbed(
      this.discordWebhook.createTrailingActivatedEmbed({
        symbol: this.symbol,
        currentPrice: this.currentPrice,
        avgEntry: this.state.averagePrice,
        tpThreshold: this.state.averagePrice * (1 + (this.config?.takeProfitPercent || 0) / 100),
      })
    );
  }

  private async executeTrailingStop(): Promise<void> {
    this.logger.info('Executing Trailing Stop');
    await this.closePosition('TRAILING_STOP');
  }

  private async closePosition(reason: string): Promise<void> {
    try {
      await this.tradingClient.closeAllPositions(this.symbol);

      const pnl = calculatePnL(this.state.averagePrice, this.currentPrice, this.state.totalSize);
      const pnlPercent = calculatePnLPercentage(this.state.averagePrice, this.currentPrice);
      const durationMinutes = (Date.now() - this.state.cycleStartTime) / 60000;

      await this.discordWebhook.sendEmbed(
        this.discordWebhook.createTPHitEmbed({
          symbol: this.symbol,
          roundsCompleted: this.state.currentRound,
          avgEntry: this.state.averagePrice,
          exitPrice: this.currentPrice,
          totalSize: this.state.totalSize,
          pnl,
          pnlPercent,
        })
      );

      const trade: TradeHistory = {
        timestamp: new Date().toISOString(),
        symbol: this.symbol,
        action: reason,
        roundsCompleted: this.state.currentRound,
        totalSize: this.state.totalSize,
        avgEntryPrice: this.state.averagePrice,
        exitPrice: this.currentPrice,
        pnLUsd: pnl,
        pnLPercentage: pnlPercent,
        durationMinutes,
        capitalUsed: this.state.averagePrice * this.state.totalSize,
      };

      await this.sheetsClient.appendTradeHistory(trade);

      if (this.averagingStrategy) {
        this.state = this.averagingStrategy.resetState();
      }
      this.hasOpenPosition = false;

      await this.updateSheets();

      this.logger.info({ pnl, pnlPercent }, 'Position closed successfully');
    } catch (error) {
      this.logger.error({ error }, 'Failed to close position');
    }
  }

  private async updateSheets(): Promise<void> {
    const cycleState: CycleState = {
      currentRound: this.state.currentRound,
      currentTier: this.state.currentTier,
      averagePrice: this.state.averagePrice,
      totalSize: this.state.totalSize,
      unrealizedPnL: calculatePnL(this.state.averagePrice, this.currentPrice, this.state.totalSize),
      lastBuyPrice: this.state.lastBuyPrice,
      trailingActive: this.state.trailingActive,
      peakPrice: this.state.peakPrice,
      lastUpdate: new Date().toISOString(),
      entryPrices: JSON.stringify(this.state.entryPrices),
      entrySizes: JSON.stringify(this.state.entrySizes),
    };

    const backupState: BackupState = {
      hasOpenPosition: this.hasOpenPosition,
      cycleRound: this.state.currentRound,
      totalInvested: this.state.averagePrice * this.state.totalSize,
      totalQuantity: this.state.totalSize,
      lastBuyPrice: this.state.lastBuyPrice,
      trailingActivated: this.state.trailingActive,
      highestPrice: this.state.peakPrice,
      currentPrice: this.currentPrice,
      unrealizedPnL: calculatePnL(this.state.averagePrice, this.currentPrice, this.state.totalSize),
      pnLPercentage: calculatePnLPercentage(this.state.averagePrice, this.currentPrice),
      timestamp: new Date().toISOString(),
    };

    await this.sheetsClient.updateCycleState(cycleState);
    await this.sheetsClient.updateBackupState(backupState);
  }

  async shutdown(): Promise<void> {
    this.logger.info('Shutting down Trading Engine');
    await this.updateSheets();
  }
}
