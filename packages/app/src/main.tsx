import { createRoot } from 'react-dom/client';
import { isBrandTheme, type CatalogVariant } from '@a2i/contracts';
import { App } from './App.js';
import { createA2uiRuntime } from './a2ui/runtime.js';
import { catalogs } from './a2ui/catalog/profileCatalog.js';
import { McpServerGateway } from './gateway/McpServerGateway.js';
import { MockServerGateway } from './gateway/MockServerGateway.js';
import type { ServerGateway } from './gateway/ServerGateway.js';
import './theme/tokens.css';
import './theme/brands.css';
import './theme/app.css';

/**
 * Composition root. The only file that knows which gateway is in use:
 * inside an MCP host (an iframe) -> McpServerGateway; a plain browser tab
 * or `?mock=1` -> MockServerGateway.
 */
async function createGateway(): Promise<ServerGateway> {
  const params = new URLSearchParams(location.search);
  const inIframe = window.parent !== window;
  if (params.has('mock') || !inIframe) {
    const theme = params.get('theme');
    return new MockServerGateway({
      catalog: (params.get('catalog') as CatalogVariant) === 'basic' ? 'basic' : 'custom',
      theme: isBrandTheme(theme) ? theme : undefined,
    });
  }
  return McpServerGateway.connect();
}

const gateway = await createGateway();
const runtime = createA2uiRuntime(gateway, catalogs);
createRoot(document.getElementById('root')!).render(<App gateway={gateway} runtime={runtime} />);
