import type { Logger } from 'pino';
import { ParadexOnboarding } from './onboarding.js';
import type { JWTToken, ParadexCredentials } from './types.js';

export class JWTManager {
  private token: JWTToken | null = null;
  private refreshTimer: NodeJS.Timeout | null = null;
  private readonly refreshIntervalMs = 180000;
  private onboarding: ParadexOnboarding;

  constructor(
    onboardingUrl: string,
    credentials: ParadexCredentials,
    private readonly logger: Logger
  ) {
    this.onboarding = new ParadexOnboarding(onboardingUrl, credentials, logger);
  }

  async initialize(): Promise<void> {
    this.logger.info('Initializing JWT Manager');
    await this.refreshToken();
    this.startAutoRefresh();
  }

  private async refreshToken(): Promise<void> {
    try {
      this.logger.info('Refreshing JWT token');
      const { token, expiresAt } = await this.onboarding.authenticate();
      
      this.token = { token, expiresAt };
      
      this.logger.info(
        { expiresAt: new Date(expiresAt) },
        'JWT token refreshed successfully'
      );
    } catch (error) {
      this.logger.error({ error }, 'Failed to refresh JWT token');
      throw error;
    }
  }

  private startAutoRefresh(): void {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
    }

    this.refreshTimer = setInterval(async () => {
      try {
        await this.refreshToken();
      } catch (error) {
        this.logger.error({ error }, 'Auto-refresh failed');
      }
    }, this.refreshIntervalMs);

    this.logger.info(
      { intervalMs: this.refreshIntervalMs },
      'Auto-refresh timer started'
    );
  }

  getToken(): string {
    if (!this.token) {
      throw new Error('JWT token not initialized');
    }

    if (Date.now() >= this.token.expiresAt) {
      this.logger.warn('JWT token expired, attempting immediate refresh');
      throw new Error('JWT token expired');
    }

    return this.token.token;
  }

  isTokenValid(): boolean {
    return this.token !== null && Date.now() < this.token.expiresAt;
  }

  async shutdown(): Promise<void> {
    if (this.refreshTimer) {
      clearInterval(this.refreshTimer);
      this.refreshTimer = null;
    }
    this.logger.info('JWT Manager shut down');
  }
}
