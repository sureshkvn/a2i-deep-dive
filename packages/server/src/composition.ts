import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FormService } from './forms/FormService.js';
import { customerProfileForm } from './forms/customerProfile.form.js';
import { ProfileSurface } from './a2ui/profileSurface.js';
import { InMemoryCustomerRepository, InMemoryEmailChangeLog } from './infra/InMemoryCustomerRepository.js';
import { InMemoryOrderRepository } from './infra/InMemoryOrderRepository.js';
import { OrdersSurface } from './a2ui/ordersSurface.js';
import type { ServerDeps } from './mcp/deps.js';

const here = dirname(fileURLToPath(import.meta.url));
export const SEED_FILE = resolve(here, '../data/customers.json');
export const ORDERS_FILE = resolve(here, '../data/orders.json');
export const APP_HTML_FILE = resolve(here, '../../app/dist/index.html');
export const DEV_HOST_FILE = resolve(here, '../../app/dist-devhost/index.html');

/** Composition root: the only place concrete classes are wired together. */
export function createDeps(overrides: Partial<ServerDeps> = {}): ServerDeps {
  const form = new FormService(customerProfileForm);
  return {
    customers: InMemoryCustomerRepository.fromFile(SEED_FILE),
    emailChanges: new InMemoryEmailChangeLog(),
    form,
    surface: new ProfileSurface(form),
    orders: InMemoryOrderRepository.fromFile(ORDERS_FILE),
    ordersSurface: new OrdersSurface(),
    callerId: process.env.SPIKE_CALLER_ID ?? 'C-1001',
    // Read on every request so `pnpm build` takes effect without a restart.
    loadAppHtml: () => (existsSync(APP_HTML_FILE) ? readFileSync(APP_HTML_FILE, 'utf8') : undefined),
    now: () => new Date(),
    ...overrides,
  };
}
