import type { Order } from '@a2i/contracts';

/** Port for order lookups (read-only in the spike). */
export interface OrderRepository {
  /** Most recent first, at most `limit` orders. */
  recentForCustomer(customerId: string, limit: number): Promise<Order[]>;
}
