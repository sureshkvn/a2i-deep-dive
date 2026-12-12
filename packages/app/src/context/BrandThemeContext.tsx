import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { applyDocumentTheme, applyHostFonts, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps/app-with-deps';
import { TOOLS, type BrandTheme } from '@a2i/contracts';
import type { HostContextSnapshot } from '../gateway/ServerGateway.js';
import { useGateway } from './GatewayContext.js';

interface BrandThemeValue {
  brand: BrandTheme;
  /** Where the active brand came from, shown in the UI for the demo. */
  source: 'user' | 'server' | 'default';
  setBrand(brand: BrandTheme): void;
  scheme: 'light' | 'dark';
}

const BrandThemeContext = createContext<BrandThemeValue | null>(null);

/**
 * Two independent axes:
 *  - light/dark comes from the HOST (hostContext.theme + style variables)
 *  - the brand comes from the user's toggle > the server hint > default
 */
export function BrandThemeProvider({ serverHint, children }: { serverHint?: BrandTheme; children: ReactNode }) {
  const gateway = useGateway();
  const [userChoice, setUserChoice] = useState<BrandTheme>();
  const [scheme, setScheme] = useState<'light' | 'dark'>(gateway.getHostContext()?.theme ?? 'light');

  // Layer 0: host tokens and light/dark, re-applied whenever the host context changes.
  useEffect(() => {
    const apply = (ctx: HostContextSnapshot | undefined) => {
      if (!ctx) return;
      if (ctx.theme) {
        applyDocumentTheme(ctx.theme);
        setScheme(ctx.theme);
      }
      if (ctx.styles?.variables) applyHostStyleVariables(ctx.styles.variables as Parameters<typeof applyHostStyleVariables>[0]);
      if (ctx.styles?.css?.fonts) applyHostFonts(ctx.styles.css.fonts);
    };
    apply(gateway.getHostContext());
    return gateway.onHostContextChanged(apply);
  }, [gateway]);

  const brand = userChoice ?? serverHint ?? 'default';
  const source = userChoice ? 'user' : serverHint ? 'server' : 'default';

  // Layer 2: brand overrides, keyed off <html data-brand>.
  useEffect(() => {
    document.documentElement.dataset.brand = brand;
  }, [brand]);

  const value = useMemo<BrandThemeValue>(
    () => ({
      brand,
      source,
      scheme,
      setBrand(next) {
        setUserChoice(next);
        // Iframe storage is unreliable, so the choice is saved on the server
        // and comes back as the server hint next time.
        gateway.call(TOOLS.setTheme, { theme: next }).catch((err) => console.warn('set_theme_preference failed', err));
      },
    }),
    [brand, source, scheme, gateway],
  );

  return <BrandThemeContext.Provider value={value}>{children}</BrandThemeContext.Provider>;
}

export function useBrand(): BrandThemeValue {
  const v = useContext(BrandThemeContext);
  if (!v) throw new Error('useBrand must be used inside <BrandThemeProvider>');
  return v;
}
