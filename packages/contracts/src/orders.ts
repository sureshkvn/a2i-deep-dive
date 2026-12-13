/** Second A2UI surface in the same app instance: the customer's recent orders. */
export const ORDERS_SURFACE_ID = 'order-history';

export type OrderStatus = 'processing' | 'shipped' | 'delivered';

export interface Order {
  id: string;
  customerId: string;
  /** ISO date, e.g. 2026-11-28. */
  placedOn: string;
  itemCount: number;
  /** In cents, to keep money out of floating point. */
  totalCents: number;
  currency: 'USD';
  status: OrderStatus;
}

/** `structuredContent` of `show_recent_orders`. */
export interface ShowOrdersOutput {
  customerId: string;
  count: number;
}
