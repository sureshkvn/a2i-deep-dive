/**
 * Records real A2UI payloads from the server's own builders into the app's
 * dev fixtures, so the mock gateway renders exactly what the server sends.
 *
 *   pnpm fixtures
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CATALOG_VARIANTS } from '@a2i/contracts';
import { createDeps } from '../src/composition.js';
import { formContext } from '../src/mcp/deps.js';

const out = resolve(dirname(fileURLToPath(import.meta.url)), '../../app/src/dev/fixtures');
mkdirSync(out, { recursive: true });

const deps = createDeps();
const customer = await deps.customers.get(deps.callerId);
if (!customer) throw new Error(`Seed has no customer ${deps.callerId}`);
const loaded = await deps.form.def.load(customer.id, formContext(deps));
if (!loaded) throw new Error('load failed');

const fixtures: Record<string, unknown> = {};
for (const variant of CATALOG_VARIANTS) {
  fixtures[`open-${variant}`] = deps.surface.open(customer, variant);
  fixtures[`edit-${variant}`] = deps.surface.edit(customer.id, loaded.version, loaded.values, variant);
}
fixtures['orders-open'] = deps.ordersSurface.open(customer.id, await deps.orders.recentForCustomer(customer.id, 5));
fixtures['json-schema'] = deps.form.jsonSchema();
fixtures['field-specs'] = deps.form.fieldSpecs();

for (const [name, value] of Object.entries(fixtures)) {
  writeFileSync(resolve(out, `${name}.json`), JSON.stringify(value, null, 2) + '\n');
}
console.log(`Wrote ${Object.keys(fixtures).length} fixtures to ${out}`);
