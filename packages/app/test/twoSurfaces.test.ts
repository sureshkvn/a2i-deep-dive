import { describe, expect, it } from 'vitest';
import { MessageProcessor } from '@a2ui/web_core/v1_0';
import { BASIC_CATALOG_ID, ORDERS_SURFACE_ID, PROFILE_CATALOG_ID, PROFILE_SURFACE_ID, type A2uiMessage } from '@a2i/contracts';
import { catalogs } from '../src/a2ui/catalog/profileCatalog.js';
import openCustom from '../src/dev/fixtures/open-custom.json';
import editCustom from '../src/dev/fixtures/edit-custom.json';
import ordersOpen from '../src/dev/fixtures/orders-open.json';

/**
 * One app instance = one MessageProcessor. Feeds the payloads recorded from the
 * real server and checks that the two surfaces are created, updated and deleted
 * independently, each with its own catalog and data model.
 */
describe('two surfaces in one app instance', () => {
  const setup = () => {
    const errors: unknown[] = [];
    const p = new MessageProcessor(catalogs, () => {}, { version: 'v1.0', errorHandler: (e) => errors.push(e) });
    const apply = (m: unknown) => p.processMessages(m as never);
    const surface = (id: string) => p.model.getSurface(id);
    return { p, apply, surface, errors };
  };

  it('opens order-history next to customer-profile, each with its own catalog', () => {
    const { p, apply, surface, errors } = setup();
    apply(openCustom);
    apply(ordersOpen);
    expect(errors).toEqual([]);
    expect([...p.model.surfacesMap.keys()]).toEqual([PROFILE_SURFACE_ID, ORDERS_SURFACE_ID]);
    expect(surface(PROFILE_SURFACE_ID)!.catalog?.id).toBe(PROFILE_CATALOG_ID);
    expect(surface(ORDERS_SURFACE_ID)!.catalog?.id).toBe(BASIC_CATALOG_ID);
    // Both surfaces have a component called `root`: ids are per surface.
    expect(surface(PROFILE_SURFACE_ID)!.componentsModel.has('root')).toBe(true);
    expect(surface(ORDERS_SURFACE_ID)!.componentsModel.has('root')).toBe(true);
  });

  it('updating the profile (switch to edit) leaves the orders surface alone', () => {
    const { apply, surface, errors } = setup();
    apply(openCustom);
    apply(ordersOpen);
    const ordersBefore = JSON.stringify(surface(ORDERS_SURFACE_ID)!.dataModel.get('/'));
    apply(editCustom);
    expect(errors).toEqual([]);
    expect(surface(PROFILE_SURFACE_ID)!.componentsModel.has('edit')).toBe(true);
    expect(JSON.stringify(surface(ORDERS_SURFACE_ID)!.dataModel.get('/'))).toBe(ordersBefore);
    expect(surface(ORDERS_SURFACE_ID)!.dataModel.get('/form')).toBeUndefined();
  });

  it('reopening orders (delete then create) refreshes it without an error', () => {
    const { p, apply, errors } = setup();
    apply(openCustom);
    apply(ordersOpen);
    apply(ordersOpen);
    expect(errors).toEqual([]);
    expect(p.model.surfacesMap.size).toBe(2);
  });

  it('closing orders deletes only that surface', () => {
    const { p, apply, surface } = setup();
    apply(openCustom);
    apply(ordersOpen);
    const profileData = JSON.stringify(surface(PROFILE_SURFACE_ID)!.dataModel.get('/customer'));
    const close: A2uiMessage[] = [{ version: '1.0', deleteSurface: { surfaceId: ORDERS_SURFACE_ID } }];
    apply(close);
    expect([...p.model.surfacesMap.keys()]).toEqual([PROFILE_SURFACE_ID]);
    expect(JSON.stringify(surface(PROFILE_SURFACE_ID)!.dataModel.get('/customer'))).toBe(profileData);
  });
});
