/**
 * End-to-end smoke test against a running server, using a real MCP client.
 * Exercises the entry tool, the view switch, all three validation tiers and the save.
 *
 *   pnpm dev:server   (in one terminal)
 *   pnpm smoke        (in another; MCP_URL defaults to http://localhost:8787/mcp)
 */
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { TOOLS, extractA2uiMessages } from '@a2i/contracts';

const url = new URL(process.env.MCP_URL ?? 'http://localhost:8787/mcp');
const client = new Client({ name: 'smoke', version: '0.1.0' });
await client.connect(new StreamableHTTPClientTransport(url));

let failures = 0;
const expect = (label: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}`);
  if (!ok) {
    failures++;
    if (detail !== undefined) console.log('      ', JSON.stringify(detail).slice(0, 400));
  }
};
const call = async (name: string, args: Record<string, unknown>) => {
  const r = await client.callTool({ name, arguments: args });
  return r as { content?: unknown[]; structuredContent?: Record<string, unknown>; isError?: boolean };
};

const tools = await client.listTools();
const visibility = (n: string) => (tools.tools.find((t) => t.name === n)?._meta as { ui?: { visibility?: string[] } })?.ui?.visibility;
expect('entry tool is model-visible', visibility(TOOLS.openProfile)?.includes('model') === true);
expect('submit tool is app-only', JSON.stringify(visibility(TOOLS.updateProfile)) === '["app"]');

const resources = await client.listResources();
expect('ui:// app resource listed', resources.resources.some((r) => r.uri.startsWith('ui://customer-profile/app/')));

const open = await call(TOOLS.openProfile, { customerId: 'C-1001' });
const openMsgs = extractA2uiMessages(open);
expect('open returns createSurface + components + data', openMsgs.length === 3, openMsgs.map((m) => Object.keys(m)));
expect('open returns a brand theme hint', typeof open.structuredContent?.brandTheme === 'string', open.structuredContent);

const edit = await call(TOOLS.switchView, { customerId: 'C-1001', view: 'edit', catalog: 'custom' });
const editComps = JSON.stringify(extractA2uiMessages(edit));
expect('edit view carries ValidatedForm with JSON Schema', editComps.includes('"ValidatedForm"') && editComps.includes('"jsonSchema"'));
expect('server-only rules are not sent to the client', !editComps.includes('mailinator') && !editComps.includes('email-change-limit'));

// The server keeps state between runs, so read the current record version from the edit view.
const formComp = extractA2uiMessages(edit)
  .flatMap((m) => ('updateComponents' in m ? m.updateComponents.components : []))
  .find((c) => c.component === 'ValidatedForm') as { spec: { version: number } } | undefined;
const version = formComp?.spec.version ?? 1;

const base = { fullName: 'Jane Doe', email: 'jane.doe@example.com', phone: '+1 732 555 0142', address: { line1: '12 Orchard Lane', line2: 'Apt 4B', city: 'Princeton', state: 'NJ', postalCode: '08540' } };
const submit = (values: unknown, extra: Record<string, unknown> = {}) =>
  call(TOOLS.updateProfile, { customerId: 'C-1001', version, values, ...extra });

// Tier 1
let r = await submit({ ...base, email: 'jane@' });
expect('tier 1: bad email rejected as a field error', (r.structuredContent?.fieldErrors as Record<string, string>)?.['/email'] !== undefined, r.structuredContent);

// Tier 2 (on demand and on submit)
const avail = await call(TOOLS.checkEmail, { email: 'ravi.kumar@example.com', customerId: 'C-1001' });
expect('tier 2: email-in-use check (on demand)', avail.structuredContent?.valid === false, avail.structuredContent);
const zip = await call(TOOLS.checkPostalCode, { postalCode: '94105', state: 'NJ' });
expect('tier 2: ZIP/state mismatch (on demand)', zip.structuredContent?.valid === false, zip.structuredContent);
const phone = await call(TOOLS.checkPhone, { phone: '(732) 555-0142' });
expect('tier 2: phone normalized to E.164', phone.structuredContent?.normalized === '+17325550142', phone.structuredContent);
r = await submit({ ...base, address: { ...base.address, postalCode: '94105' } });
expect('tier 2: re-run on submit', (r.structuredContent?.fieldErrors as Record<string, string>)?.['/address/postalCode'] !== undefined, r.structuredContent);

// Tier 3
r = await submit({ ...base, email: 'jane@mailinator.com' });
expect('tier 3: disposable domain rejected', (r.structuredContent?.fieldErrors as Record<string, string>)?.['/email'] !== undefined, r.structuredContent);
r = await call(TOOLS.updateProfile, { customerId: 'C-1002', version, values: { ...base, email: 'x@example.com' } });
expect('tier 3: cannot edit someone else\'s profile', (r.structuredContent?.fieldErrors as Record<string, string>)?._form !== undefined, r.structuredContent);
r = await submit(base, { version: 99 });
expect('tier 3: stale version rejected', (r.structuredContent?.fieldErrors as Record<string, string>)?._form !== undefined, r.structuredContent);

// Basic variant returns errors through the data model
r = await submit({ ...base, email: 'jane@mailinator.com' }, { catalog: 'basic' });
expect('basic variant: errors arrive as updateDataModel /form/errors', JSON.stringify(extractA2uiMessages(r)).includes('/form/errors'), extractA2uiMessages(r));

// Save (basic variant sends the state as a one-item list)
r = await submit({ ...base, address: { ...base.address, state: ['NJ'] }, phone: '(732) 555-0199' }, { idempotencyKey: `k-${Date.now()}`, catalog: 'basic' });
expect('valid submit saves and swaps back to the card', r.structuredContent?.ok === true && JSON.stringify(extractA2uiMessages(r)).includes('"card"'), r.structuredContent);
const key = `k-${Date.now()}-again`;
const first = await call(TOOLS.updateProfile, { customerId: 'C-1001', version: version + 1, values: base, idempotencyKey: key });
const again = await call(TOOLS.updateProfile, { customerId: 'C-1001', version: version + 1, values: base, idempotencyKey: key });
expect('first save with a fresh key succeeds', first.structuredContent?.ok === true, first.structuredContent);
expect('same idempotency key returns the same result', again.structuredContent?.ok === true, again.structuredContent);

// Second surface in the same app instance
expect('orders tools are app-only', JSON.stringify(visibility(TOOLS.showOrders)) === '["app"]' && JSON.stringify(visibility(TOOLS.hideOrders)) === '["app"]');
const shown = await call(TOOLS.showOrders, { customerId: 'C-1001' });
const shownMsgs = extractA2uiMessages(shown);
expect(
  'show_recent_orders: delete + create order-history, then components and data',
  JSON.stringify(shownMsgs.map((m) => Object.keys(m).find((k) => k !== 'version'))) === '["deleteSurface","createSurface","updateComponents","updateDataModel"]' &&
    shownMsgs.every((m) => JSON.stringify(m).includes('"surfaceId":"order-history"')),
  shownMsgs.map((m) => Object.keys(m)),
);
expect('show_recent_orders: recent orders listed', shown.structuredContent?.count === 4, shown.structuredContent);
const hidden = await call(TOOLS.hideOrders, { customerId: 'C-1001' });
expect('hide_recent_orders: only deleteSurface order-history', JSON.stringify(extractA2uiMessages(hidden)) === '[{"version":"1.0","deleteSurface":{"surfaceId":"order-history"}}]', extractA2uiMessages(hidden));

await client.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
