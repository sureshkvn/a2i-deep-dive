import { BASIC_CATALOG_ID, ORDERS_SURFACE_ID, TOOLS, type A2uiComponent, type A2uiMessage, type Order } from '@a2i/contracts';
import { a2ui, path, ui } from './messages.js';

/**
 * Builds the `order-history` surface: a second surface that lives next to
 * `customer-profile` in the same app instance (iframe). It is opened and closed
 * by app-only tools called from inside the iframe, so it never needs a new iframe.
 *
 * It uses only basic-catalog components, so it renders with the official
 * basic catalog whatever catalog the profile surface was opened with.
 */
export class OrdersSurface {
  constructor(readonly surfaceId: string = ORDERS_SURFACE_ID) {}

  /**
   * Opens (or reopens) the surface. The server is stateless and cannot know
   * whether the surface is already open, and `createSurface` on an existing id
   * is an error. `deleteSurface` on a missing id does nothing, so
   * delete-then-create is always safe and doubles as a refresh.
   */
  open(customerId: string, orders: Order[]): A2uiMessage[] {
    return [
      a2ui.deleteSurface(this.surfaceId),
      a2ui.createSurface(this.surfaceId, BASIC_CATALOG_ID),
      a2ui.updateComponents(this.surfaceId, ordersComponents(orders.length)),
      a2ui.updateDataModel(this.surfaceId, '/', { customerId, orders: orders.map(orderRow) }),
    ];
  }

  close(): A2uiMessage[] {
    return [a2ui.deleteSurface(this.surfaceId)];
  }
}

/** One row per order, bound to `/orders/<i>/…`. */
export function ordersComponents(count: number): A2uiComponent[] {
  const rows: A2uiComponent[] = [];
  const rowIds: string[] = [];
  for (let i = 0; i < count; i++) {
    const id = `order_${i}`;
    rowIds.push(id);
    rows.push(
      ui.column(id, [`${id}_label`, `${id}_detail`]),
      ui.text(`${id}_label`, path(`/orders/${i}/label`)),
      ui.text(`${id}_detail`, path(`/orders/${i}/detail`), 'caption'),
    );
  }
  if (count === 0) {
    rowIds.push('orders_empty');
    rows.push(ui.text('orders_empty', 'No orders yet.', 'caption'));
  }
  return [
    ui.column('root', ['orders_card']),
    ui.card('orders_card', 'orders_body'),
    ui.column('orders_body', ['orders_title', 'orders_list', 'orders_divider', 'orders_actions']),
    ui.text('orders_title', '## Recent orders'),
    ui.column('orders_list', rowIds),
    ...rows,
    ui.divider('orders_divider'),
    ui.row('orders_actions', ['orders_close'], { justify: 'end' }),
    ui.button('orders_close', 'orders_close_label', {
      name: TOOLS.hideOrders,
      context: { customerId: path('/customerId') },
    }),
    ui.text('orders_close_label', 'Close'),
  ];
}

const STATUS: Record<Order['status'], string> = { processing: 'Processing', shipped: 'Shipped', delivered: 'Delivered' };

/** Presentation values for one row (formatted on the server, like the card's address). */
export function orderRow(o: Order) {
  const total = new Intl.NumberFormat('en-US', { style: 'currency', currency: o.currency }).format(o.totalCents / 100);
  const date = new Date(`${o.placedOn}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return {
    id: o.id,
    label: `**${o.id}** · ${total}`,
    detail: `${date} · ${o.itemCount} item${o.itemCount === 1 ? '' : 's'} · ${STATUS[o.status]}`,
  };
}
