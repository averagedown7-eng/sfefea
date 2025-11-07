import type { Logger } from 'pino';
import { BaseRestClient } from './base_client.js';
import type { OrderRequest, OrderResponse } from './types.js';

export class TradingClient extends BaseRestClient {
  constructor(
    baseUrl: string,
    getToken: () => string,
    logger: Logger
  ) {
    super(baseUrl, getToken, logger);
  }

  async submitOrder(request: OrderRequest): Promise<OrderResponse> {
    this.logger.info({ request }, 'Submitting order');
    
    try {
      const response = await this.post<OrderResponse>('/orders', request);
      this.logger.info({ response }, 'Order submitted successfully');
      return response;
    } catch (error) {
      this.logger.error({ error, request }, 'Failed to submit order');
      throw error;
    }
  }

  async getOrder(orderId: string): Promise<OrderResponse> {
    this.logger.debug({ orderId }, 'Fetching order');
    return this.get<OrderResponse>(`/orders/${orderId}`);
  }

  async cancelOrder(orderId: string): Promise<OrderResponse> {
    this.logger.info({ orderId }, 'Cancelling order');
    
    try {
      const response = await this.delete<OrderResponse>(`/orders/${orderId}`);
      this.logger.info({ orderId }, 'Order cancelled successfully');
      return response;
    } catch (error) {
      this.logger.error({ error, orderId }, 'Failed to cancel order');
      throw error;
    }
  }

  async closeAllPositions(market: string): Promise<OrderResponse> {
    this.logger.info({ market }, 'Closing all positions');
    
    try {
      const response = await this.post<OrderResponse>('/orders/close-all', { market });
      this.logger.info({ market }, 'All positions closed');
      return response;
    } catch (error) {
      this.logger.error({ error, market }, 'Failed to close positions');
      throw error;
    }
  }
}
