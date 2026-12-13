import { McpServer } from '@modelcontextprotocol/server';
import { registerProfileAppResource } from './appResource.js';
import { registerEntryTool } from './entryTool.js';
import { registerFormTools } from './formTools.js';
import { registerOrdersTools } from './ordersTools.js';
import type { ServerDeps } from './deps.js';

/** Builds a fully registered MCP server. Cheap enough to create per request (stateless HTTP). */
export function createMcpServer(deps: ServerDeps): McpServer {
  const server = new McpServer({ name: 'a2i-customer-profile', version: '0.1.0' });
  const appUri = registerProfileAppResource(server, deps);
  registerEntryTool(server, deps, appUri);
  registerFormTools(server, deps);
  registerOrdersTools(server, deps);
  return server;
}
