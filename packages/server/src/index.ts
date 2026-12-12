import { createMcpExpressApp } from '@modelcontextprotocol/express';
import { NodeStreamableHTTPServerTransport } from '@modelcontextprotocol/node';
import { existsSync, readFileSync } from 'node:fs';
import { createDeps, DEV_HOST_FILE } from './composition.js';
import { createMcpServer } from './mcp/createMcpServer.js';

const PORT = Number(process.env.PORT ?? 8787);
const deps = createDeps();

// Bind to 0.0.0.0 so the cloudflared tunnel (Host: *.trycloudflare.com) can reach us.
// Set ALLOWED_HOSTS=localhost,abc.trycloudflare.com to turn host validation back on.
const allowedHosts = process.env.ALLOWED_HOSTS?.split(',').map((h) => h.trim()).filter(Boolean);
const app = createMcpExpressApp({ host: '0.0.0.0', ...(allowedHosts?.length ? { allowedHosts } : {}) });

app.get('/health', (_req, res) => {
  res.json({ ok: true, caller: deps.callerId, appBuilt: deps.loadAppHtml() !== undefined });
});

// Dev-only local MCP Apps host (same origin as /mcp). Built by `pnpm build`.
app.get('/dev-host', (_req, res) => {
  if (!existsSync(DEV_HOST_FILE)) return void res.status(404).send('Run `pnpm build` first.');
  res.type('html').send(readFileSync(DEV_HOST_FILE, 'utf8'));
});

// Stateless Streamable HTTP: a fresh server + transport per request; the repository is shared.
app.post('/mcp', async (req, res) => {
  const server = createMcpServer(deps);
  const transport = new NodeStreamableHTTPServerTransport({ sessionIdGenerator: undefined });
  res.on('close', () => {
    void transport.close();
    void server.close();
  });
  try {
    await server.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('MCP request failed', err);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
    }
  }
});

const methodNotAllowed = (_req: unknown, res: { status(n: number): { json(b: unknown): void } }) =>
  res.status(405).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Method not allowed (stateless server)' }, id: null });
app.get('/mcp', methodNotAllowed);
app.delete('/mcp', methodNotAllowed);

app.listen(PORT, () => {
  console.log(`MCP server on http://localhost:${PORT}/mcp (caller ${deps.callerId})`);
  console.log(`Local test host: http://localhost:${PORT}/dev-host`);
  if (!deps.loadAppHtml()) console.warn('App bundle not found: run `pnpm build` so ui://customer-profile/app can be served.');
});
