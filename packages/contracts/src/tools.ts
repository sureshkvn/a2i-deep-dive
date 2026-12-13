import type { BrandTheme } from './theme.js';
import type { Customer } from './customer.js';
import type { FieldErrors } from './errors.js';

/**
 * Every MCP tool the server exposes. Only `openProfile` is visible to the model.
 * `showOrders` and `hideOrders` drive a second surface (`order-history`) in the same app instance.
 */
export const TOOLS = {
  openProfile: 'open_customer_profile',
  switchView: 'switch_profile_view',
  checkEmail: 'check_email_available',
  checkPhone: 'check_phone',
  checkPostalCode: 'check_postal_code',
  updateProfile: 'update_customer_profile',
  setTheme: 'set_theme_preference',
  showOrders: 'show_recent_orders',
  hideOrders: 'hide_recent_orders',
} as const;

export type ToolName = (typeof TOOLS)[keyof typeof TOOLS];

/** Which catalog the edit form is rendered with. */
export const CATALOG_VARIANTS = ['custom', 'basic'] as const;
export type CatalogVariant = (typeof CATALOG_VARIANTS)[number];

export type ProfileView = 'card' | 'edit';

/** `structuredContent` of `open_customer_profile`. */
export interface OpenProfileOutput {
  customerId: string;
  catalog: CatalogVariant;
  brandTheme: BrandTheme;
  /** Where the hint came from, for the demo: 'argument' | 'preference' | 'season' | 'default'. */
  brandThemeSource: string;
}

/** `structuredContent` of `update_customer_profile`. */
export type UpdateProfileOutput =
  | { ok: true; customer: Customer; summary: string }
  | { ok: false; fieldErrors: FieldErrors };
