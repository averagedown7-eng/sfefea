import 'dotenv/config';
import pino from 'pino';
import { JWTManager } from './auth/jwt_manager.js';
import { ParadexWebSocketClient } from './ws/client.js';
import { TradingClient } from './rest/trading.js';
import { AccountClient } from './rest/account.js';
import { GoogleSheetsClient } from './sheets/client.js';
import { DiscordWebhook } from './discord/webhook.js';
import { TradingEngine } from './core/engine.js';

const logger = pino({
  level: process.env.LOG_LEVEL || 'info',
  transport: {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'SYS:standard',
      ignore: 'pid,hostname',
    },
  },
});

async function main() {
  logger.info('Starting Paradex Averaging Down Bot');

  const paradexOnboardingUrl = process.env.PARADEX_ONBOARDING_URL || 'https://api.paradex.trade/v1/auth/onboarding';
  const paradexRestUrl = process.env.PARADEX_REST_URL || 'https://api.paradex.trade/v1';
  const paradexWsUrl = process.env.PARADEX_WS_URL || 'wss://ws.paradex.trade/v1';
  const symbol = process.env.SYMBOL || 'BTC-USD-PERP';

  if (!process.env.PARADEX_ACCOUNT) {
    logger.error('PARADEX_ACCOUNT environment variable is required');
    logger.info('Please add your Paradex account address using Replit Secrets');
    process.exit(1);
  }

  if (!process.env.SHEETS_DOC_ID) {
    logger.error('SHEETS_DOC_ID environment variable is required');
    logger.info('Please add your Google Sheets document ID using Replit Secrets');
    process.exit(1);
  }

  const googleCredentials = {
    client_email: process.env.GOOGLE_CLIENT_EMAIL || '',
    private_key: (process.env.GOOGLE_PRIVATE_KEY || '').replace(/\\n/g, '\n'),
  };

  const discordWebhookUrl = process.env.DISCORD_WEBHOOK_URL || '';

  const jwtManager = new JWTManager(
    paradexOnboardingUrl,
    {
      account: process.env.PARADEX_ACCOUNT!,
      privateKey: process.env.PARADEX_PRIVATE_KEY || '',
    },
    logger
  );

  await jwtManager.initialize();

  const wsClient = new ParadexWebSocketClient(
    paradexWsUrl,
    () => jwtManager.getToken(),
    symbol,
    logger
  );

  const tradingClient = new TradingClient(
    paradexRestUrl,
    () => jwtManager.getToken(),
    logger
  );

  const accountClient = new AccountClient(
    paradexRestUrl,
    () => jwtManager.getToken(),
    logger
  );

  const sheetsClient = new GoogleSheetsClient(
    googleCredentials,
    process.env.SHEETS_DOC_ID!,
    logger
  );

  const discordWebhook = new DiscordWebhook(discordWebhookUrl, logger);

  const engine = new TradingEngine(
    wsClient,
    tradingClient,
    accountClient,
    sheetsClient,
    discordWebhook,
    symbol,
    logger
  );

  await engine.initialize();

  await wsClient.connect();

  logger.info('Bot started successfully and monitoring markets');

  process.on('SIGINT', async () => {
    logger.info('Received SIGINT, shutting down gracefully');
    await engine.shutdown();
    await wsClient.disconnect();
    await jwtManager.shutdown();
    process.exit(0);
  });

  process.on('SIGTERM', async () => {
    logger.info('Received SIGTERM, shutting down gracefully');
    await engine.shutdown();
    await wsClient.disconnect();
    await jwtManager.shutdown();
    process.exit(0);
  });
}

main().catch((error) => {
  logger.error({ error }, 'Fatal error in main');
  process.exit(1);
});
