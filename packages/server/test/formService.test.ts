import { describe, expect, it } from 'vitest';
import { createDeps } from '../src/composition.js';
import { formContext } from '../src/mcp/deps.js';
import { BasicCatalogStrategy } from '../src/a2ui/strategies/BasicCatalogStrategy.js';

const valid = {
  fullName: 'Jane Doe',
  email: 'jane.doe@example.com',
  phone: '+1 732 555 0142',
  address: { line1: '12 Orchard Lane', city: 'Princeton', state: 'NJ', postalCode: '08540' },
};
const meta = { customerId: 'C-1001', version: 1 };

describe('FormService: three validation tiers', () => {
  it('tier 1 reports schema errors keyed by JSON Pointer', async () => {
    const deps = createDeps();
    const r = await deps.form.validate({ ...valid, address: { ...valid.address, postalCode: '8540' } }, meta, formContext(deps));
    expect(r.ok).toBe(false);
    expect(!r.ok && r.fieldErrors['/address/postalCode']).toMatch(/ZIP/);
  });

  it('tier 2 runs remote checks on submit', async () => {
    const deps = createDeps();
    const r = await deps.form.validate({ ...valid, email: 'ravi.kumar@example.com' }, meta, formContext(deps));
    expect(!r.ok && r.fieldErrors['/email']).toMatch(/already used/);
  });

  it('tier 3 stops at a form-level error', async () => {
    const deps = createDeps({ callerId: 'C-1002' });
    const r = await deps.form.validate({ ...valid, email: 'jane@mailinator.com' }, meta, formContext(deps));
    expect(!r.ok && r.fieldErrors._form).toMatch(/your own profile/);
    expect(!r.ok && r.fieldErrors['/email']).toBeUndefined();
  });

  it('limits email changes to two per day', async () => {
    const deps = createDeps();
    let version = 1;
    for (const email of ['a1@example.com', 'a2@example.com']) {
      const r = await deps.form.submit({ values: { ...valid, email }, meta: { ...meta, version } }, formContext(deps));
      expect(r.ok).toBe(true);
      version++;
    }
    const third = await deps.form.submit({ values: { ...valid, email: 'a3@example.com' }, meta: { ...meta, version } }, formContext(deps));
    expect(!third.ok && third.fieldErrors['/email']).toMatch(/at most 2/);
  });

  it('never puts UI metadata or server rules in the JSON Schema', () => {
    const deps = createDeps();
    const text = JSON.stringify(deps.form.jsonSchema());
    expect(text).not.toContain('"ui"');
    expect(text).not.toContain('mailinator');
  });
});

describe('BasicCatalogStrategy', () => {
  it('maps JSON Schema keywords to A2UI checks', async () => {
    const deps = createDeps();
    const loaded = await deps.form.def.load('C-1001', formContext(deps));
    const comps = new BasicCatalogStrategy().components({
      service: deps.form,
      customerId: 'C-1001',
      version: 1,
      values: loaded!.values,
      surfaceId: 's',
    });
    const email = comps.find((c) => c.id === 'f_email')!;
    const calls = (email['@checks'] as { condition: { '@call': string } }[]).map((c) => c.condition['@call']);
    expect(calls).toEqual(['required', 'length', 'email']);
    const zip = comps.find((c) => c.id === 'f_address_postalCode')!;
    expect(JSON.stringify(zip['@checks'])).toContain('regex');
  });
});
