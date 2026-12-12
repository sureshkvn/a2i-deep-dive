/**
 * Dev-only MCP Apps host. Served by the MCP server at /dev-host (same origin
 * as /mcp, so no CORS). It exercises the REAL path: McpServerGateway inside a
 * sandboxed iframe, postMessage to this host, tools/call to the server.
 * Not part of the app bundle.
 */
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { AppBridge, PostMessageTransport } from '@modelcontextprotocol/ext-apps/app-bridge';

const logEl = document.getElementById('log')!;
const frameEl = document.getElementById('frame')!;
let scheme: 'light' | 'dark' = 'light';
let bridge: AppBridge | undefined;

const log = (label: string, detail?: unknown, cls = '') => {
  const div = document.createElement('div');
  div.className = `log-entry ${cls}`;
  div.innerHTML = `<b></b> <span></span>`;
  div.querySelector('b')!.textContent = label;
  div.querySelector('span')!.textContent = detail === undefined ? '' : JSON.stringify(detail).slice(0, 600);
  logEl.prepend(div);
};

const hostStyles = () => ({
  variables: {
    '--color-background-primary': scheme === 'dark' ? '#1f1e1d' : '#ffffff',
    '--color-background-secondary': scheme === 'dark' ? '#2a2927' : '#f7f6f3',
    '--color-text-primary': scheme === 'dark' ? '#f2f1ee' : '#1a1915',
    '--color-text-secondary': scheme === 'dark' ? '#b5b3ad' : '#6b6a65',
    '--color-border-primary': scheme === 'dark' ? '#45433f' : '#dedcd5',
  },
});

const client = new Client({ name: 'dev-host', version: '0.1.0' });
await client.connect(new StreamableHTTPClientTransport(new URL('/mcp', location.href)));
log('connected', { server: client.getServerVersion() });

async function open(catalog: string, theme?: string) {
  const args: Record<string, unknown> = { catalog, ...(theme ? { theme } : {}) };
  log('model → tools/call open_customer_profile', args);
  const result = await client.callTool({ name: 'open_customer_profile', arguments: args });
  // Like a real host: the app URI comes from the tool's _meta.ui.resourceUri (content-hashed).
  const { tools } = await client.listTools();
  const uri = (tools.find((t) => t.name === 'open_customer_profile')?._meta as { ui?: { resourceUri?: string } } | undefined)
    ?.ui?.resourceUri;
  if (!uri) throw new Error('open_customer_profile has no _meta.ui.resourceUri');
  const resource = await client.readResource({ uri });
  const html = (resource.contents[0] as { text?: string }).text ?? '';
  log('resources/read', { uri, bytes: html.length });

  frameEl.innerHTML = '';
  const iframe = document.createElement('iframe');
  iframe.setAttribute('sandbox', 'allow-scripts');
  iframe.srcdoc = html;
  frameEl.append(iframe);
  await new Promise((r) => iframe.addEventListener('load', r, { once: true }));

  bridge = new AppBridge(
    client,
    { name: 'dev-host', version: '0.1.0' },
    { serverTools: {}, logging: {}, updateModelContext: { text: {} } },
    { hostContext: { theme: scheme, styles: hostStyles() } } as never,
  );
  bridge.onupdatemodelcontext = async (params) => {
    log('app → ui/update-model-context', params.content, 'model');
    return {};
  };
  bridge.onsizechange = (p) => {
    if (p.height) iframe.style.height = `${p.height}px`;
  };
  bridge.oninitialized = () => {
    log('app initialized → sending tool result');
    void bridge!.sendToolResult(result as never);
  };
  await bridge.connect(new PostMessageTransport(iframe.contentWindow!, iframe.contentWindow!));
  // connect() installs automatic forwarding to the client; replace it with a logging version.
  bridge.oncalltool = async (params) => {
    log('app → tools/call ' + params.name, params.arguments);
    const r = await client.callTool(params);
    log('   ← result', r.structuredContent ?? '(a2ui/text)');
    return r as never;
  };
}

document.querySelectorAll<HTMLButtonElement>('[data-open]').forEach((b) =>
  b.addEventListener('click', () => void open(b.dataset.open!, b.dataset.theme).catch((e) => log('error', String(e)))),
);
document.getElementById('scheme')!.addEventListener('click', () => {
  scheme = scheme === 'light' ? 'dark' : 'light';
  document.body.classList.toggle('dark', scheme === 'dark');
  bridge?.setHostContext({ theme: scheme, styles: hostStyles() } as never);
  log('host context changed', { theme: scheme });
});
