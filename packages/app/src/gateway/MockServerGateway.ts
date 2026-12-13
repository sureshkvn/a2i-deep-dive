import {
  A2UI_VERSION,
  FORM_ERROR_KEY,
  ORDERS_SURFACE_ID,
  PROFILE_SURFACE_ID,
  TOOLS,
  type A2uiMessage,
  type BrandTheme,
  type CatalogVariant,
  type CheckResult,
  type Customer,
  type FieldErrors,
  type FieldUiSpec,
  type JsonSchemaObject,
} from '@a2i/contracts';
import openCustom from '../dev/fixtures/open-custom.json';
import openBasic from '../dev/fixtures/open-basic.json';
import editCustom from '../dev/fixtures/edit-custom.json';
import editBasic from '../dev/fixtures/edit-basic.json';
import ordersOpen from '../dev/fixtures/orders-open.json';
import jsonSchema from '../dev/fixtures/json-schema.json';
import fieldSpecs from '../dev/fixtures/field-specs.json';
import { JsonSchemaValidator } from '../validation/jsonSchemaValidation.js';
import {
  BufferedEmitter,
  type HostContextSnapshot,
  type ServerGateway,
  type ToolOutcome,
} from './ServerGateway.js';

/**
 * Test double: runs the whole UI with no host and no server.
 *
 * A2UI payloads come from fixtures recorded from the real server
 * (`pnpm fixtures`), so the mock renders exactly what the server sends.
 * The tier-2 and tier-3 logic below is a FAKE with the same outcomes as
 * the server for the demo data; the server remains the source of truth.
 */
export class MockServerGateway implements ServerGateway {
  readonly kind = 'mock' as const;
  private customer: Customer;
  private readonly results = new BufferedEmitter<ToolOutcome>();
  private readonly contextListeners = new Set<(ctx: HostContextSnapshot) => void>();
  private hostContext: HostContextSnapshot;
  private readonly validator = new JsonSchemaValidator(jsonSchema as JsonSchemaObject, fieldSpecs as FieldUiSpec[]);
  /** Last thing sent to the "model", shown by the dev toolbar. */
  lastModelNote = '';

  constructor(opts: { catalog: CatalogVariant; theme?: BrandTheme; scheme?: 'light' | 'dark' }) {
    const open = clone((opts.catalog === 'basic' ? openBasic : openCustom) as A2uiMessage[]);
    const root = open.find((m) => 'updateDataModel' in m && m.updateDataModel.path === '/');
    this.customer = ((root as { updateDataModel: { value: { customer: Customer } } }).updateDataModel.value).customer;
    this.hostContext = mockHostContext(opts.scheme ?? 'light');
    // What a host does after the handshake: push the entry tool's result.
    this.results.emit({
      messages: open,
      data: { brandTheme: opts.theme ?? 'holiday', brandThemeSource: opts.theme ? 'argument' : 'season', catalog: opts.catalog },
      text: 'mock: open_customer_profile',
      isError: false,
    });
  }

  async call<T = Record<string, unknown>>(tool: string, args: Record<string, unknown>): Promise<ToolOutcome<T>> {
    await delay(250); // feel the round trip
    const out = this.handle(tool, args);
    return out as ToolOutcome<T>;
  }

  async notifyModel(summary: string): Promise<void> {
    this.lastModelNote = summary;
    console.info('[mock] ui/update-model-context:', summary);
  }

  onToolResult(listener: (outcome: ToolOutcome) => void): () => void {
    return this.results.subscribe(listener);
  }

  getHostContext(): HostContextSnapshot {
    return this.hostContext;
  }

  onHostContextChanged(listener: (ctx: HostContextSnapshot) => void): () => void {
    this.contextListeners.add(listener);
    return () => this.contextListeners.delete(listener);
  }

  /** Dev toolbar: imitate the host switching light/dark. */
  setColorScheme(scheme: 'light' | 'dark'): void {
    this.hostContext = mockHostContext(scheme);
    this.contextListeners.forEach((l) => l(this.hostContext));
  }

  private handle(tool: string, args: Record<string, unknown>): ToolOutcome {
    const catalog = (args.catalog as CatalogVariant | undefined) ?? 'custom';
    switch (tool) {
      case TOOLS.switchView:
        return ok(args.view === 'edit' ? this.editMessages(catalog) : this.cardMessages(catalog, false));
      case TOOLS.checkEmail:
        return check(String(args.email).toLowerCase() === 'ravi.kumar@example.com'
          ? { valid: false, message: 'This email is already used by another customer' }
          : { valid: true });
      case TOOLS.checkPhone: {
        const digits = String(args.phone).replace(/\D/g, '');
        const e164 = digits.length === 10 ? '+1' + digits : '+' + digits;
        return check(digits.length >= 10 ? { valid: true, normalized: e164 } : { valid: false, message: 'Add the country code' });
      }
      case TOOLS.checkPostalCode:
        return check(zipOk(String(args.postalCode), String(args.state))
          ? { valid: true }
          : { valid: false, message: `This ZIP code is not in ${String(args.state)}` });
      case TOOLS.updateProfile:
        return this.submit(args, catalog);
      case TOOLS.setTheme:
        return { messages: [], data: { ok: true }, text: 'saved', isError: false };
      // Second surface in the same app instance (recorded from the server's OrdersSurface).
      case TOOLS.showOrders:
        return ok(clone(ordersOpen as A2uiMessage[]));
      case TOOLS.hideOrders:
        return ok([{ version: A2UI_VERSION, deleteSurface: { surfaceId: ORDERS_SURFACE_ID } }]);
      default:
        return { messages: [], text: `mock: unknown tool ${tool}`, isError: true };
    }
  }

  private submit(args: Record<string, unknown>, catalog: CatalogVariant): ToolOutcome {
    const values = clone(args.values as Record<string, any>);
    if (Array.isArray(values?.address?.state)) values.address.state = values.address.state[0];

    let errors: FieldErrors = this.validator.validate(values);
    if (!Object.keys(errors).length) {
      if (Number(args.version) !== this.customer.version) errors = { [FORM_ERROR_KEY]: 'This profile changed elsewhere. Cancel and reopen it.' };
      else if (String(values.email).endsWith('@mailinator.com')) errors = { '/email': 'Use a permanent email address' };
      else if (String(values.email).toLowerCase() === 'ravi.kumar@example.com') errors = { '/email': 'This email is already used by another customer' };
      else if (!zipOk(values.address.postalCode, values.address.state)) errors = { '/address/postalCode': `This ZIP code is not in ${values.address.state}` };
    }
    if (Object.keys(errors).length) {
      const messages = catalog === 'basic' ? [dataModel('/form/errors', errorsToTree(errors))] : [];
      return { messages, data: { ok: false, fieldErrors: errors }, text: 'Profile not saved', isError: false };
    }

    const digits = String(values.phone).replace(/\D/g, '');
    values.phone = digits.length === 10 ? '+1' + digits : '+' + digits; // the real server normalizes to E.164
    this.customer = { ...this.customer, ...values, version: this.customer.version + 1 };
    const summary = `The user updated their profile in the app (mock): now ${this.customer.email}, ${this.customer.phone}.`;
    return { messages: this.cardMessages(catalog, true), data: { ok: true, customer: this.customer, summary }, text: summary, isError: false };
  }

  private editMessages(catalog: CatalogVariant): A2uiMessage[] {
    const messages = clone((catalog === 'basic' ? editBasic : editCustom) as A2uiMessage[]);
    const values = { fullName: this.customer.fullName, email: this.customer.email, phone: this.customer.phone, address: { ...this.customer.address } };
    for (const m of messages) {
      if ('updateComponents' in m) {
        const form = m.updateComponents.components.find((c) => c.component === 'ValidatedForm');
        if (form) {
          form.values = values;
          (form.spec as { version: number }).version = this.customer.version;
        }
      }
      if ('updateDataModel' in m && m.updateDataModel.path === '/form' && catalog === 'basic') {
        m.updateDataModel.value = {
          values: { ...values, address: { ...values.address, state: [values.address.state] } },
          version: this.customer.version,
          errors: {},
          status: '',
        };
      }
    }
    return messages;
  }

  private cardMessages(catalog: CatalogVariant, refresh: boolean): A2uiMessage[] {
    const a = this.customer.address;
    const messages: A2uiMessage[] = [];
    if (refresh) {
      messages.push(
        dataModel('/customer', this.customer),
        dataModel('/view', { addressText: `${[a.line1, a.line2].filter(Boolean).join(', ')}, ${a.city}, ${a.state} ${a.postalCode}`, catalog }),
      );
    }
    messages.push(dataModel('/form', {}), {
      version: A2UI_VERSION,
      updateComponents: { surfaceId: PROFILE_SURFACE_ID, components: [{ id: 'root', component: 'Column', children: ['card'] }] },
    });
    return messages;
  }
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clone = <T>(v: T): T => structuredClone(v);
const ok = (messages: A2uiMessage[]): ToolOutcome => ({ messages, text: 'ok', isError: false });
const check = (r: CheckResult): ToolOutcome => ({ messages: [], data: { ...r }, text: JSON.stringify(r), isError: false });
const dataModel = (path: string, value: unknown): A2uiMessage => ({
  version: A2UI_VERSION,
  updateDataModel: { surfaceId: PROFILE_SURFACE_ID, path, value },
});

function zipOk(zip: string, state: string): boolean {
  const z3 = Number(zip.slice(0, 3));
  if (state === 'NJ') return z3 >= 70 && z3 <= 89;
  if (state === 'CA') return z3 >= 900 && z3 <= 961;
  return true;
}

function errorsToTree(errors: FieldErrors): Record<string, unknown> {
  const tree: Record<string, any> = {};
  for (const [key, message] of Object.entries(errors)) {
    const parts = key.startsWith('/') ? key.slice(1).split('/') : [key];
    let node = tree;
    parts.forEach((p, i) => (i === parts.length - 1 ? (node[p] = message) : (node = node[p] ??= {})));
  }
  return tree;
}

/** A tiny stand-in for the host's style variables (light/dark). */
function mockHostContext(scheme: 'light' | 'dark'): HostContextSnapshot {
  const dark = scheme === 'dark';
  return {
    theme: scheme,
    styles: {
      variables: {
        '--color-background-primary': dark ? '#1f1e1d' : '#ffffff',
        '--color-background-secondary': dark ? '#2a2927' : '#f7f6f3',
        '--color-text-primary': dark ? '#f2f1ee' : '#1a1915',
        '--color-text-secondary': dark ? '#b5b3ad' : '#6b6a65',
        '--color-border-primary': dark ? '#45433f' : '#dedcd5',
        '--font-sans': 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
        '--border-radius-md': '10px',
      },
    },
  };
}
