import type { Logger } from 'pino';
import { BaseRestClient } from './base_client.js';
import type { Position, AccountBalance, OrderResponse } from './types.js';

export class AccountClient extends BaseRestClient {
  constructor(
    baseUrl: string,
    getToken: () => string,
    logger: Logger
  ) {
    super(baseUrl, getToken, logger);
  }

  async getPosition(market: string): Promise<Position | null> {
    this.logger.debug({ market }, 'Fetching position');
    
    try {
      const positions = await this.get<Position[]>('/positions');
      const position = positions.find(p => p.market === market);
      return position || null;
    } catch (error) {
      this.logger.error({ error, market }, 'Failed to fetch position');
      throw error;
    }
  }

  async getOpenOrders(market?: string): Promise<OrderResponse[]> {
    this.logger.debug({ market }, 'Fetching open orders');
    
    try {
      const path = market ? `/orders?market=${market}&status=OPEN` : '/orders?status=OPEN';
      const orders = await this.get<OrderResponse[]>(path);
      return orders;
    } catch (error) {
      this.logger.error({ error, market }, 'Failed to fetch open orders');
      throw error;
    }
  }

  async getBalances(): Promise<AccountBalance[]> {
    this.logger.debug('Fetching account balances');
    
    try {
      const balances = await this.get<AccountBalance[]>('/balances');
      return balances;
    } catch (error) {
      this.logger.error({ error }, 'Failed to fetch balances');
      throw error;
    }
  }
}
