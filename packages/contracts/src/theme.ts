export const BRAND_THEMES = ['default', 'holiday', 'summer'] as const;

export type BrandTheme = (typeof BRAND_THEMES)[number];

export function isBrandTheme(value: unknown): value is BrandTheme {
  return typeof value === 'string' && (BRAND_THEMES as readonly string[]).includes(value);
}
