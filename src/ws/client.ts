import WebSocket from 'ws';
import type { Logger } from 'pino';
import { EventEmitter } from 'events';
import { exponentialBackoff } from '../utils/math.js';
import { ChannelManager } from './channels.js';
import type { WebSocketMessage, SubscribeMessage, PingMessage } from './types.js';

export class ParadexWebSocketClient extends EventEmitter {
  private ws: WebSocket | null = null;
  private reconnectAttempt = 0;
  private readonly maxReconnectAttempt = 10;
  private readonly baseBackoffMs = 1000;
  private readonly capBackoffMs = 60000;
  private pingInterval: NodeJS.Timeout | null = null;
  private readonly pingIntervalMs = 15000;
  private channelManager: ChannelManager;
  private isShuttingDown = false;
  private reconnectTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly wsUrl: string,
    private readonly getToken: () => string,
    private readonly symbol: string,
    private readonly logger: Logger
  ) {
    super();
    this.channelManager = new ChannelManager();
  }

  async connect(): Promise<void> {
    if (this.isShuttingDown) {
      this.logger.warn('Cannot connect: client is shutting down');
      return;
    }

    try {
      const token = this.getToken();
      const url = `${this.wsUrl}?token=${token}`;
      
      this.logger.info({ url: this.wsUrl }, 'Connecting to Paradex WebSocket');
      
      this.ws = new WebSocket(url);

      this.ws.on('open', () => this.handleOpen());
      this.ws.on('message', (data) => this.handleMessage(data));
      this.ws.on('error', (error) => this.handleError(error));
      this.ws.on('close', (code, reason) => this.handleClose(code, reason));
      this.ws.on('ping', () => this.handlePing());
      this.ws.on('pong', () => this.handlePong());

    } catch (error) {
      this.logger.error({ error }, 'Failed to connect to WebSocket');
      await this.scheduleReconnect();
    }
  }

  private handleOpen(): void {
    this.logger.info('WebSocket connected successfully');
    this.reconnectAttempt = 0;
    this.emit('connected');
    
    this.subscribeToChannels();
    this.startPingInterval();
  }

  private subscribeToChannels(): void {
    const channels = this.channelManager.getRequiredChannels(this.symbol);
    
    for (const channel of channels) {
      if (!this.channelManager.isSubscribed(channel)) {
        this.subscribe(channel);
      }
    }
  }

  private subscribe(channel: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
      this.logger.warn({ channel }, 'Cannot subscribe: WebSocket not ready');
      return;
    }

    const message: SubscribeMessage = {
      method: 'subscribe',
      params: { channel },
    };

    this.ws.send(JSON.stringify(message));
    this.channelManager.markSubscribed(channel);
    this.logger.info({ channel }, 'Subscribed to channel');
  }

  private handleMessage(data: WebSocket.Data): void {
    try {
      const message = JSON.parse(data.toString()) as WebSocketMessage | { method: string };

      if ('method' in message) {
        if (message.method === 'subscribed') {
          this.logger.debug({ message }, 'Subscription confirmed');
          return;
        }
        return;
      }

      if ('channel' in message) {
        this.emit('message', message);
        
        if (message.channel.startsWith('bbo.')) {
          this.emit('bbo', message);
        } else if (message.channel === 'fills') {
          this.emit('fill', message);
        } else if (message.channel === 'positions') {
          this.emit('position', message);
        } else if (message.channel === 'orders') {
          this.emit('order', message);
        }
      }
    } catch (error) {
      this.logger.error({ error, data: data.toString() }, 'Failed to parse WebSocket message');
    }
  }

  private handleError(error: Error): void {
    this.logger.error({ error }, 'WebSocket error');
    this.emit('error', error);
  }

  private handleClose(code: number, reason: Buffer): void {
    this.logger.warn(
      { code, reason: reason.toString() },
      'WebSocket connection closed'
    );
    
    this.stopPingInterval();
    this.channelManager.clearAll();
    this.emit('disconnected');

    if (!this.isShuttingDown) {
      this.scheduleReconnect();
    }
  }

  private handlePing(): void {
    this.logger.debug('Received ping from server');
  }

  private handlePong(): void {
    this.logger.debug('Received pong from server');
  }

  private startPingInterval(): void {
    this.stopPingInterval();
    
    this.pingInterval = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        const pingMsg: PingMessage = { method: 'ping' };
        this.ws.send(JSON.stringify(pingMsg));
        this.logger.debug('Sent ping to server');
      }
    }, this.pingIntervalMs);

    this.logger.debug({ intervalMs: this.pingIntervalMs }, 'Ping interval started');
  }

  private stopPingInterval(): void {
    if (this.pingInterval) {
      clearInterval(this.pingInterval);
      this.pingInterval = null;
    }
  }

  private async scheduleReconnect(): Promise<void> {
    if (this.isShuttingDown) {
      return;
    }

    if (this.reconnectAttempt >= this.maxReconnectAttempt) {
      this.logger.error('Max reconnect attempts reached, giving up');
      this.emit('reconnect_failed');
      return;
    }

    const backoffMs = exponentialBackoff(
      this.reconnectAttempt,
      this.baseBackoffMs,
      this.capBackoffMs,
      true
    );

    this.reconnectAttempt++;
    
    this.logger.info(
      { attempt: this.reconnectAttempt, backoffMs },
      'Scheduling reconnect'
    );

    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, backoffMs);
  }

  async disconnect(): Promise<void> {
    this.isShuttingDown = true;
    
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.stopPingInterval();

    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }

    this.channelManager.clearAll();
    this.logger.info('WebSocket client disconnected');
  }

  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }
}
