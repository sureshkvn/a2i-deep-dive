import { isBrandTheme, type BrandTheme, type Customer } from '@a2i/contracts';

export interface ThemeDecision {
  theme: BrandTheme;
  source: 'argument' | 'preference' | 'season' | 'default';
}

/**
 * Server-side brand theme hint. Precedence:
 *   1. an explicit `theme` argument (the user asked in chat)
 *   2. the customer's saved preference (set by the in-app toggle)
 *   3. the season: holiday Nov 15 - Jan 5, summer Jun - Aug
 *   4. default
 * The user's toggle in the app still overrides whatever this returns.
 */
export function decideTheme(requested: unknown, customer: Customer | undefined, now: Date): ThemeDecision {
  if (isBrandTheme(requested)) return { theme: requested, source: 'argument' };
  if (customer?.themePreference) return { theme: customer.themePreference, source: 'preference' };
  const season = seasonalTheme(now);
  return season ? { theme: season, source: 'season' } : { theme: 'default', source: 'default' };
}

export function seasonalTheme(now: Date): BrandTheme | undefined {
  const m = now.getMonth() + 1;
  const d = now.getDate();
  if ((m === 11 && d >= 15) || m === 12 || (m === 1 && d <= 5)) return 'holiday';
  if (m >= 6 && m <= 8) return 'summer';
  return undefined;
}
