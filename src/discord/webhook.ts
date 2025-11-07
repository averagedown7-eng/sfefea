import { request } from 'undici';
import type { Logger } from 'pino';

export interface DiscordEmbed {
  title: string;
  description?: string;
  color: number;
  fields: Array<{ name: string; value: string; inline?: boolean }>;
  timestamp?: string;
}

export interface DiscordWebhookPayload {
  embeds: DiscordEmbed[];
}

export class DiscordWebhook {
  constructor(
    private readonly webhookUrl: string,
    private readonly logger: Logger
  ) {}

  async sendEmbed(embed: DiscordEmbed): Promise<void> {
    return this.sendEmbeds([embed]);
  }

  async sendEmbeds(embeds: DiscordEmbed[]): Promise<void> {
    if (embeds.length > 10) {
      this.logger.warn({ count: embeds.length }, 'Too many embeds, truncating to 10');
      embeds = embeds.slice(0, 10);
    }

    try {
      const payload: DiscordWebhookPayload = { embeds };

      const response = await request(this.webhookUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.statusCode !== 204 && response.statusCode !== 200) {
        const body = await response.body.text();
        throw new Error(`Discord webhook failed with status ${response.statusCode}: ${body}`);
      }

      this.logger.debug({ embedCount: embeds.length }, 'Discord embeds sent successfully');
    } catch (error) {
      this.logger.error({ error }, 'Failed to send Discord webhook');
    }
  }

  createRoundExecutedEmbed(data: {
    symbol: string;
    round: number;
    tier: number;
    price: number;
    size: number;
    avgPrice: number;
    totalSize: number;
  }): DiscordEmbed {
    return {
      title: '🔄 Round Executed',
      description: `New averaging down round completed`,
      color: 0x3498db,
      fields: [
        { name: 'Symbol', value: data.symbol, inline: true },
        { name: 'Round', value: `${data.round}`, inline: true },
        { name: 'Tier', value: `${data.tier}`, inline: true },
        { name: 'Entry Price', value: `$${data.price.toFixed(2)}`, inline: true },
        { name: 'Size', value: data.size.toFixed(4), inline: true },
        { name: 'Avg Price', value: `$${data.avgPrice.toFixed(2)}`, inline: true },
        { name: 'Total Size', value: data.totalSize.toFixed(4), inline: true },
      ],
      timestamp: new Date().toISOString(),
    };
  }

  createTPHitEmbed(data: {
    symbol: string;
    roundsCompleted: number;
    avgEntry: number;
    exitPrice: number;
    totalSize: number;
    pnl: number;
    pnlPercent: number;
  }): DiscordEmbed {
    const color = data.pnl >= 0 ? 0x2ecc71 : 0xe74c3c;
    const emoji = data.pnl >= 0 ? '✅' : '❌';

    return {
      title: `${emoji} Take Profit Hit`,
      description: `Position closed successfully`,
      color,
      fields: [
        { name: 'Symbol', value: data.symbol, inline: true },
        { name: 'Rounds', value: `${data.roundsCompleted}`, inline: true },
        { name: 'Total Size', value: data.totalSize.toFixed(4), inline: true },
        { name: 'Avg Entry', value: `$${data.avgEntry.toFixed(2)}`, inline: true },
        { name: 'Exit Price', value: `$${data.exitPrice.toFixed(2)}`, inline: true },
        { name: 'PnL', value: `$${data.pnl.toFixed(2)}`, inline: true },
        { name: 'PnL %', value: `${data.pnlPercent.toFixed(2)}%`, inline: true },
      ],
      timestamp: new Date().toISOString(),
    };
  }

  createTrailingActivatedEmbed(data: {
    symbol: string;
    currentPrice: number;
    avgEntry: number;
    tpThreshold: number;
  }): DiscordEmbed {
    return {
      title: '📈 Trailing TP Activated',
      description: `Take profit threshold reached, trailing stop now active`,
      color: 0xf39c12,
      fields: [
        { name: 'Symbol', value: data.symbol, inline: true },
        { name: 'Current Price', value: `$${data.currentPrice.toFixed(2)}`, inline: true },
        { name: 'Avg Entry', value: `$${data.avgEntry.toFixed(2)}`, inline: true },
        { name: 'TP Threshold', value: `$${data.tpThreshold.toFixed(2)}`, inline: true },
      ],
      timestamp: new Date().toISOString(),
    };
  }

  createTrailingStoppedEmbed(data: {
    symbol: string;
    exitPrice: number;
    peakPrice: number;
    dropPercent: number;
  }): DiscordEmbed {
    return {
      title: '🛑 Trailing Stop Hit',
      description: `Trailing stop triggered, position closed`,
      color: 0x9b59b6,
      fields: [
        { name: 'Symbol', value: data.symbol, inline: true },
        { name: 'Exit Price', value: `$${data.exitPrice.toFixed(2)}`, inline: true },
        { name: 'Peak Price', value: `$${data.peakPrice.toFixed(2)}`, inline: true },
        { name: 'Drop %', value: `${data.dropPercent.toFixed(2)}%`, inline: true },
      ],
      timestamp: new Date().toISOString(),
    };
  }

  createErrorEmbed(error: string): DiscordEmbed {
    return {
      title: '⚠️ Bot Error',
      description: error,
      color: 0xe74c3c,
      fields: [],
      timestamp: new Date().toISOString(),
    };
  }
}
