import { useEffect, useState } from 'react';
import { isBrandTheme, type BrandTheme } from '@a2i/contracts';
import { GatewayContext, RuntimeContext } from './context/GatewayContext.js';
import { BrandThemeProvider } from './context/BrandThemeContext.js';
import { SurfaceHost } from './a2ui/SurfaceHost.js';
import { ThemeToggle } from './theme/ThemeToggle.js';
import { DevToolbar } from './dev/DevToolbar.js';
import { MockServerGateway } from './gateway/MockServerGateway.js';
import type { ServerGateway } from './gateway/ServerGateway.js';
import type { A2uiRuntime } from './a2ui/runtime.js';

export function App({ gateway, runtime }: { gateway: ServerGateway; runtime: A2uiRuntime }) {
  const [serverHint, setServerHint] = useState<BrandTheme>();

  // The host pushes the entry tool's result: A2UI for the surface + the theme hint.
  useEffect(
    () =>
      gateway.onToolResult((outcome) => {
        runtime.apply(outcome);
        const hint = (outcome.data as { brandTheme?: unknown } | undefined)?.brandTheme;
        if (isBrandTheme(hint)) setServerHint(hint);
      }),
    [gateway, runtime],
  );

  return (
    <GatewayContext.Provider value={gateway}>
      <RuntimeContext.Provider value={runtime}>
        <BrandThemeProvider serverHint={serverHint}>
          <main className="cp-app">
            <ThemeToggle />
            <SurfaceHost processor={runtime.processor} />
            {gateway instanceof MockServerGateway && <DevToolbar gateway={gateway} />}
          </main>
        </BrandThemeProvider>
      </RuntimeContext.Provider>
    </GatewayContext.Provider>
  );
}
