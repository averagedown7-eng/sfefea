export class OrderGate {
  private pendingOrders: Set<string> = new Set();
  private orderHistory: Map<string, number> = new Map();
  private readonly historyTtlMs = 300000;

  canSubmitOrder(clientOrderId: string): boolean {
    if (this.pendingOrders.has(clientOrderId)) {
      return false;
    }
    
    const lastSubmit = this.orderHistory.get(clientOrderId);
    if (lastSubmit && Date.now() - lastSubmit < this.historyTtlMs) {
      return false;
    }
    
    return true;
  }

  markOrderPending(clientOrderId: string): void {
    this.pendingOrders.add(clientOrderId);
    this.orderHistory.set(clientOrderId, Date.now());
  }

  markOrderComplete(clientOrderId: string): void {
    this.pendingOrders.delete(clientOrderId);
  }

  clearOldHistory(): void {
    const now = Date.now();
    for (const [orderId, timestamp] of this.orderHistory.entries()) {
      if (now - timestamp > this.historyTtlMs) {
        this.orderHistory.delete(orderId);
      }
    }
  }

  isPending(clientOrderId: string): boolean {
    return this.pendingOrders.has(clientOrderId);
  }

  getPendingCount(): number {
    return this.pendingOrders.size;
  }
}
