import { request } from 'undici';
import type { Logger } from 'pino';
import { exponentialBackoff, sleep } from '../utils/math.js';

export class BaseRestClient {
  private readonly maxRetries = 3;

  constructor(
    protected readonly baseUrl: string,
    protected readonly getToken: () => string,
    protected readonly logger: Logger
  ) {}

  protected async makeRequest<T>(
    method: string,
    path: string,
    body?: unknown,
    retryAttempt = 0
  ): Promise<T> {
    try {
      const token = this.getToken();
      const url = `${this.baseUrl}${path}`;

      const response = await request(url, {
        method: method as any,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: body ? JSON.stringify(body) : undefined,
      });

      if (response.statusCode === 429 || (response.statusCode >= 500 && response.statusCode < 600)) {
        if (retryAttempt < this.maxRetries) {
          const backoffMs = exponentialBackoff(retryAttempt, 1000, 10000, true);
          this.logger.warn(
            { statusCode: response.statusCode, retryAttempt, backoffMs },
            'Retryable error, backing off'
          );
          await sleep(backoffMs);
          return this.makeRequest<T>(method, path, body, retryAttempt + 1);
        }
      }

      if (response.statusCode < 200 || response.statusCode >= 300) {
        const errorBody = await response.body.text();
        throw new Error(`HTTP ${response.statusCode}: ${errorBody}`);
      }

      const data = await response.body.json() as T;
      return data;
    } catch (error) {
      this.logger.error({ error, method, path }, 'REST request failed');
      throw error;
    }
  }

  protected async get<T>(path: string): Promise<T> {
    return this.makeRequest<T>('GET', path);
  }

  protected async post<T>(path: string, body: unknown): Promise<T> {
    return this.makeRequest<T>('POST', path, body);
  }

  protected async put<T>(path: string, body: unknown): Promise<T> {
    return this.makeRequest<T>('PUT', path, body);
  }

  protected async delete<T>(path: string): Promise<T> {
    return this.makeRequest<T>('DELETE', path);
  }
}
