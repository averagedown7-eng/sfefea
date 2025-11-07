import type { Logger } from 'pino';

export class RiskControls {
  constructor(private readonly logger: Logger) {}

  validateOrderSize(size: number, minSize: number = 0.001, maxSize: number = 1000): boolean {
    if (size < minSize) {
      this.logger.warn({ size, minSize }, 'Order size below minimum');
      return false;
    }

    if (size > maxSize) {
      this.logger.warn({ size, maxSize }, 'Order size above maximum');
      return false;
    }

    return true;
  }

  validatePrice(price: number): boolean {
    if (price <= 0) {
      this.logger.warn({ price }, 'Invalid price');
      return false;
    }

    if (!isFinite(price)) {
      this.logger.warn({ price }, 'Price is not finite');
      return false;
    }

    return true;
  }

  shouldAllowTrade(
    hasOpenOrders: boolean,
    isReconnecting: boolean
  ): boolean {
    if (hasOpenOrders) {
      this.logger.warn('Cannot trade: pending orders exist');
      return false;
    }

    if (isReconnecting) {
      this.logger.warn('Cannot trade: system is reconnecting');
      return false;
    }

    return true;
  }
}
