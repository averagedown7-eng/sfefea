import { request } from 'undici';
import type { Logger } from 'pino';
import type { OnboardingResponse, ParadexCredentials } from './types.js';

export class ParadexOnboarding {
  constructor(
    private readonly onboardingUrl: string,
    private readonly credentials: ParadexCredentials,
    private readonly logger: Logger
  ) {}

  async authenticate(): Promise<{ token: string; expiresAt: number }> {
    this.logger.info('Starting Paradex onboarding authentication');
    
    try {
      const response = await request(this.onboardingUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          account: this.credentials.account,
        }),
      });

      if (response.statusCode !== 200) {
        const body = await response.body.text();
        throw new Error(`Onboarding failed with status ${response.statusCode}: ${body}`);
      }

      const data = await response.body.json() as OnboardingResponse;
      
      const expiresAt = data.expires_at || Date.now() + 3600000;
      
      this.logger.info({ expiresAt: new Date(expiresAt) }, 'JWT token obtained successfully');
      
      return {
        token: data.jwt_token,
        expiresAt,
      };
    } catch (error) {
      this.logger.error({ error }, 'Onboarding authentication failed');
      throw error;
    }
  }
}
