import { createContext, useContext } from 'react';
import type { ServerGateway } from '../gateway/ServerGateway.js';
import type { A2uiRuntime } from '../a2ui/runtime.js';

/** Dependency injection: any component, including catalog components, can reach the gateway. */
export const GatewayContext = createContext<ServerGateway | null>(null);
export const RuntimeContext = createContext<A2uiRuntime | null>(null);

export function useGateway(): ServerGateway {
  const g = useContext(GatewayContext);
  if (!g) throw new Error('useGateway must be used inside <GatewayContext.Provider>');
  return g;
}

export function useRuntime(): A2uiRuntime {
  const r = useContext(RuntimeContext);
  if (!r) throw new Error('useRuntime must be used inside <RuntimeContext.Provider>');
  return r;
}
