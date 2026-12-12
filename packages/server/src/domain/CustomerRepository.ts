import type { BrandTheme, Customer, CustomerProfileValues } from '@a2i/contracts';

export type UpdateOutcome =
  | { kind: 'updated'; customer: Customer }
  | { kind: 'not-found' }
  | { kind: 'version-conflict'; current: Customer };

/**
 * Port for customer persistence. The spike uses an in-memory adapter;
 * a Firestore or Cloud SQL adapter would implement the same interface.
 */
export interface CustomerRepository {
  get(id: string): Promise<Customer | undefined>;
  findByEmail(email: string): Promise<Customer | undefined>;
  update(id: string, values: CustomerProfileValues, expectedVersion: number): Promise<UpdateOutcome>;
  setThemePreference(id: string, theme: BrandTheme): Promise<void>;
}

/** Records email changes so a server-only rule can rate-limit them. */
export interface EmailChangeLog {
  record(customerId: string, at: Date): void;
  countSince(customerId: string, since: Date): number;
}
