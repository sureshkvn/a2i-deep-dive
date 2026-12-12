import { readFileSync } from 'node:fs';
import type { BrandTheme, Customer, CustomerProfileValues } from '@a2i/contracts';
import type { CustomerRepository, EmailChangeLog, UpdateOutcome } from '../domain/CustomerRepository.js';

/** In-memory adapter seeded from a JSON file. Data resets on restart. */
export class InMemoryCustomerRepository implements CustomerRepository {
  private readonly byId = new Map<string, Customer>();

  constructor(seed: Customer[]) {
    for (const c of seed) this.byId.set(c.id, structuredClone(c));
  }

  static fromFile(path: string): InMemoryCustomerRepository {
    return new InMemoryCustomerRepository(JSON.parse(readFileSync(path, 'utf8')) as Customer[]);
  }

  async get(id: string): Promise<Customer | undefined> {
    const c = this.byId.get(id);
    return c && structuredClone(c);
  }

  async findByEmail(email: string): Promise<Customer | undefined> {
    const needle = email.trim().toLowerCase();
    for (const c of this.byId.values()) if (c.email.toLowerCase() === needle) return structuredClone(c);
    return undefined;
  }

  async update(id: string, values: CustomerProfileValues, expectedVersion: number): Promise<UpdateOutcome> {
    const current = this.byId.get(id);
    if (!current) return { kind: 'not-found' };
    if (current.version !== expectedVersion) return { kind: 'version-conflict', current: structuredClone(current) };
    const next: Customer = { ...current, ...structuredClone(values), version: current.version + 1 };
    this.byId.set(id, next);
    return { kind: 'updated', customer: structuredClone(next) };
  }

  async setThemePreference(id: string, theme: BrandTheme): Promise<void> {
    const c = this.byId.get(id);
    if (c) c.themePreference = theme;
  }
}

export class InMemoryEmailChangeLog implements EmailChangeLog {
  private readonly events = new Map<string, Date[]>();

  record(customerId: string, at: Date): void {
    const list = this.events.get(customerId) ?? [];
    list.push(at);
    this.events.set(customerId, list);
  }

  countSince(customerId: string, since: Date): number {
    return (this.events.get(customerId) ?? []).filter((d) => d >= since).length;
  }
}
