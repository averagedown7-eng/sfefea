import type { Logger } from 'pino';
import { BaseRestClient } from './base_client.js';
import type { BBOData } from './types.js';

export class MarketsClient extends BaseRestClient {
  constructor(
    baseUrl: string,
    getToken: () => string,
    logger: Logger
  ) {
    super(baseUrl, getToken, logger);
  }

  async getBBO(market: string): Promise<BBOData> {
    this.logger.debug({ market }, 'Fetching BBO');
    
    try {
      const bbo = await this.get<BBOData>(`/markets/${market}/bbo`);
      return bbo;
    } catch (error) {
      this.logger.error({ error, market }, 'Failed to fetch BBO');
      throw error;
    }
  }
}
