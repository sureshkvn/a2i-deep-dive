import { describe, expect, it } from 'vitest';
import { BASIC_CATALOG_ID, ORDERS_SURFACE_ID, TOOLS, type A2uiComponent } from '@a2i/contracts';
import { createDeps } from '../src/composition.js';
import { orderRow } from '../src/a2ui/ordersSurface.js';

const componentsOf = (msgs: ReturnType<ReturnType<typeof createDeps>['ordersSurface']['open']>) =>
  msgs.flatMap((m) => ('updateComponents' in m ? m.updateComponents.components : [])) as A2uiComponent[];

describe('OrdersSurface: a second surface for the same app instance', () => {
  it('opens with delete-then-create on its own surface id and the basic catalog', async () => {
    const deps = createDeps();
    const orders = await deps.orders.recentForCustomer('C-1001', 5);
    const msgs = deps.ordersSurface.open('C-1001', orders);
    expect(msgs.map((m) => Object.keys(m).find((k) => k !== 'version'))).toEqual([
      'deleteSurface',
      'createSurface',
      'updateComponents',
      'updateDataModel',
    ]);
    for (const m of msgs) expect(JSON.stringify(m)).toContain(`"surfaceId":"${ORDERS_SURFACE_ID}"`);
    expect('createSurface' in msgs[1]! && msgs[1].createSurface.catalogId).toBe(BASIC_CATALOG_ID);
  });

  it('every child reference points at a component it sends', async () => {
    const deps = createDeps();
    for (const count of [0, 4]) {
      const orders = (await deps.orders.recentForCustomer('C-1001', 5)).slice(0, count);
      const comps = componentsOf(deps.ordersSurface.open('C-1001', orders));
      const ids = new Set(comps.map((c) => c.id));
      const refs = comps.flatMap((c) => [...((c.children as string[]) ?? []), ...(c.child ? [c.child as string] : [])]);
      expect(refs.filter((r) => !ids.has(r))).toEqual([]);
    }
  });

  it('lists the most recent orders first and the Close button calls hide_recent_orders', async () => {
    const deps = createDeps();
    const orders = await deps.orders.recentForCustomer('C-1001', 5);
    expect(orders.map((o) => o.placedOn)).toEqual([...orders.map((o) => o.placedOn)].sort().reverse());
    const close = componentsOf(deps.ordersSurface.open('C-1001', orders)).find((c) => c.id === 'orders_close');
    expect((close?.action as { event: { name: string } }).event.name).toBe(TOOLS.hideOrders);
  });

  it('close() only deletes the orders surface', () => {
    const deps = createDeps();
    expect(deps.ordersSurface.close()).toEqual([{ version: '1.0', deleteSurface: { surfaceId: ORDERS_SURFACE_ID } }]);
  });

  it('formats a row on the server', () => {
    expect(
      orderRow({ id: 'O-1', customerId: 'C-1', placedOn: '2026-11-28', itemCount: 1, totalCents: 4999, currency: 'USD', status: 'shipped' }),
    ).toEqual({ id: 'O-1', label: '**O-1** · $49.99', detail: 'Nov 28, 2026 · 1 item · Shipped' });
  });
});
