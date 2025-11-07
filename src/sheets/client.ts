import { google } from 'googleapis';
import type { Logger } from 'pino';
import { exponentialBackoff, sleep } from '../utils/math.js';
import type { StrategyConfig, CycleState, BackupState, TradeHistory } from './types.js';

export class GoogleSheetsClient {
  private sheets;
  private readonly spreadsheetId: string;
  private readonly maxRetries = 3;
  private writeQueue: Array<() => Promise<void>> = [];
  private isProcessingQueue = false;

  constructor(
    credentials: { client_email: string; private_key: string },
    spreadsheetId: string,
    private readonly logger: Logger
  ) {
    const auth = new google.auth.JWT(
      credentials.client_email,
      undefined,
      credentials.private_key,
      ['https://www.googleapis.com/auth/spreadsheets']
    );

    this.sheets = google.sheets({ version: 'v4', auth });
    this.spreadsheetId = spreadsheetId;
  }

  async readStrategyConfig(): Promise<StrategyConfig | null> {
    try {
      const response = await this.sheets.spreadsheets.values.get({
        spreadsheetId: this.spreadsheetId,
        range: 'Strategy Config!A2:R2',
      });

      const row = response.data.values?.[0];
      if (!row) {
        this.logger.warn('No strategy config found in sheet');
        return null;
      }

      return {
        symbol: String(row[0] || ''),
        initialCapitalPercent: Number(row[1] || 0),
        leverage: Number(row[2] || 1),
        drawdownPercent: Number(row[3] || 0),
        takeProfitPercent: Number(row[4] || 0),
        trailingProfitActive: String(row[5]).toLowerCase() === 'true',
        trailingDropPercent: Number(row[6] || 0),
        tier1MaxRound: Number(row[7] || 0),
        tier1AmountMultiplier: Number(row[8] || 1),
        tier1DrawdownMultiplier: Number(row[9] || 1),
        tier2MaxRound: Number(row[10] || 0),
        tier2AmountMultiplier: Number(row[11] || 1),
        tier2DrawdownMultiplier: Number(row[12] || 1),
        tier3MaxRound: Number(row[13] || 0),
        tier3AmountMultiplier: Number(row[14] || 1),
        tier3DrawdownMultiplier: Number(row[15] || 1),
        tier4AmountMultiplier: Number(row[16] || 1),
        tier4DrawdownMultiplier: Number(row[17] || 1),
      };
    } catch (error) {
      this.logger.error({ error }, 'Failed to read strategy config');
      throw error;
    }
  }

  async readCycleState(): Promise<CycleState | null> {
    try {
      const response = await this.sheets.spreadsheets.values.get({
        spreadsheetId: this.spreadsheetId,
        range: 'Cycle State!A2:K2',
      });

      const row = response.data.values?.[0];
      if (!row) {
        return null;
      }

      return {
        currentRound: Number(row[0] || 0),
        currentTier: Number(row[1] || 1),
        averagePrice: Number(row[2] || 0),
        totalSize: Number(row[3] || 0),
        unrealizedPnL: Number(row[4] || 0),
        lastBuyPrice: Number(row[5] || 0),
        trailingActive: String(row[6]).toLowerCase() === 'true',
        peakPrice: Number(row[7] || 0),
        lastUpdate: String(row[8] || ''),
        entryPrices: String(row[9] || ''),
        entrySizes: String(row[10] || ''),
      };
    } catch (error) {
      this.logger.error({ error }, 'Failed to read cycle state');
      throw error;
    }
  }

  async updateCycleState(state: CycleState, retryAttempt = 0): Promise<void> {
    const operation = async () => {
      try {
        const values = [[
          state.currentRound,
          state.currentTier,
          state.averagePrice,
          state.totalSize,
          state.unrealizedPnL,
          state.lastBuyPrice,
          state.trailingActive,
          state.peakPrice,
          state.lastUpdate,
          state.entryPrices,
          state.entrySizes,
        ]];

        await this.sheets.spreadsheets.values.update({
          spreadsheetId: this.spreadsheetId,
          range: 'Cycle State!A2:K2',
          valueInputOption: 'RAW',
          requestBody: { values },
        });

        this.logger.debug('Cycle state updated successfully');
      } catch (error: any) {
        if (error.code === 429 && retryAttempt < this.maxRetries) {
          const backoffMs = exponentialBackoff(retryAttempt, 1000, 10000, true);
          this.logger.warn({ retryAttempt, backoffMs }, 'Rate limited, backing off');
          await sleep(backoffMs);
          return this.updateCycleState(state, retryAttempt + 1);
        }
        throw error;
      }
    };

    this.enqueueWrite(operation);
  }

  async updateBackupState(state: BackupState, retryAttempt = 0): Promise<void> {
    const operation = async () => {
      try {
        const values = [[
          state.hasOpenPosition,
          state.cycleRound,
          state.totalInvested,
          state.totalQuantity,
          state.lastBuyPrice,
          state.trailingActivated,
          state.highestPrice,
          state.currentPrice,
          state.unrealizedPnL,
          state.pnLPercentage,
          state.timestamp,
        ]];

        await this.sheets.spreadsheets.values.update({
          spreadsheetId: this.spreadsheetId,
          range: 'Backup State!A2:K2',
          valueInputOption: 'RAW',
          requestBody: { values },
        });

        this.logger.debug('Backup state updated successfully');
      } catch (error: any) {
        if (error.code === 429 && retryAttempt < this.maxRetries) {
          const backoffMs = exponentialBackoff(retryAttempt, 1000, 10000, true);
          this.logger.warn({ retryAttempt, backoffMs }, 'Rate limited, backing off');
          await sleep(backoffMs);
          return this.updateBackupState(state, retryAttempt + 1);
        }
        throw error;
      }
    };

    this.enqueueWrite(operation);
  }

  async appendTradeHistory(trade: TradeHistory, retryAttempt = 0): Promise<void> {
    const operation = async () => {
      try {
        const values = [[
          trade.timestamp,
          trade.symbol,
          trade.action,
          trade.roundsCompleted,
          trade.totalSize,
          trade.avgEntryPrice,
          trade.exitPrice,
          trade.pnLUsd,
          trade.pnLPercentage,
          trade.durationMinutes,
          trade.capitalUsed,
        ]];

        await this.sheets.spreadsheets.values.append({
          spreadsheetId: this.spreadsheetId,
          range: 'Trade History!A2:K2',
          valueInputOption: 'RAW',
          requestBody: { values },
        });

        this.logger.info('Trade history appended successfully');
      } catch (error: any) {
        if (error.code === 429 && retryAttempt < this.maxRetries) {
          const backoffMs = exponentialBackoff(retryAttempt, 1000, 10000, true);
          this.logger.warn({ retryAttempt, backoffMs }, 'Rate limited, backing off');
          await sleep(backoffMs);
          return this.appendTradeHistory(trade, retryAttempt + 1);
        }
        throw error;
      }
    };

    this.enqueueWrite(operation);
  }

  private enqueueWrite(operation: () => Promise<void>): void {
    this.writeQueue.push(operation);
    
    if (!this.isProcessingQueue) {
      this.processQueue();
    }
  }

  private async processQueue(): Promise<void> {
    if (this.isProcessingQueue || this.writeQueue.length === 0) {
      return;
    }

    this.isProcessingQueue = true;

    while (this.writeQueue.length > 0) {
      const operation = this.writeQueue.shift();
      if (operation) {
        try {
          await operation();
          await sleep(100);
        } catch (error) {
          this.logger.error({ error }, 'Failed to process write operation');
        }
      }
    }

    this.isProcessingQueue = false;
  }
}
