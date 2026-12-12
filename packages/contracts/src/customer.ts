import type { BrandTheme } from './theme.js';

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
}

export interface Customer {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  address: Address;
  /** Optimistic-concurrency version, bumped on every successful update. */
  version: number;
  themePreference?: BrandTheme;
}

/** The editable part of a customer: what the form submits. */
export type CustomerProfileValues = Pick<Customer, 'fullName' | 'email' | 'phone' | 'address'>;
