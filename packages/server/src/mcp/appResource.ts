import type { McpServer } from '@modelcontextprotocol/server';
import { registerAppResource, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server';
import { appResourceUri, type ServerDeps } from './deps.js';

const NOT_BUILT = `<!doctype html><html><body style="font-family:system-ui;padding:16px">
<p>The Customer Profile app has not been built. Run <code>pnpm build</code> and reload.</p></body></html>`;

/** Serves the single-file React bundle as the MCP App's `ui://` resource. */
export function registerProfileAppResource(server: McpServer, deps: ServerDeps): string {
  const html = deps.loadAppHtml();
  const uri = appResourceUri(html);
  registerAppResource(
    server,
    'Customer Profile app',
    uri,
    {
      description: 'Renders the A2UI customer-profile surface (card + edit form).',
      mimeType: RESOURCE_MIME_TYPE,
      // Everything is inlined, so the app needs no external domains.
      _meta: { ui: { csp: { connectDomains: [], resourceDomains: [] } } },
    },
    async () => ({
      contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: html ?? NOT_BUILT }],
    }),
  );
  return uri;
}
