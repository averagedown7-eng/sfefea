export class ChannelManager {
  private subscribedChannels: Set<string> = new Set();

  getRequiredChannels(symbol: string): string[] {
    return [
      `bbo.${symbol}`,
      'fills',
      'positions',
      'orders',
    ];
  }

  markSubscribed(channel: string): void {
    this.subscribedChannels.add(channel);
  }

  markUnsubscribed(channel: string): void {
    this.subscribedChannels.delete(channel);
  }

  isSubscribed(channel: string): boolean {
    return this.subscribedChannels.has(channel);
  }

  clearAll(): void {
    this.subscribedChannels.clear();
  }

  getSubscribedChannels(): string[] {
    return Array.from(this.subscribedChannels);
  }
}
