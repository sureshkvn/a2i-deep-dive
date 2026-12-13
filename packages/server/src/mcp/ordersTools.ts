import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { TOOLS, type ShowOrdersOutput } from '@a2i/contracts';
import { toolResult, type ServerDeps } from './deps.js';

const appOnly = { ui: { visibility: ['app'] as ('app' | 'model')[] } };
const RECENT_LIMIT = 5;

/**
 * App-only tools for the second surface. They are called from inside the
 * profile's iframe (the card's "Recent orders" button and the orders "Close"
 * button), so the `order-history` surface appears in the SAME app instance,
 * next to `customer-profile`, instead of in a new iframe.
 */
export function registerOrdersTools(server: McpServer, deps: ServerDeps): void {
  registerAppTool(
    server,
    TOOLS.showOrders,
    {
      description: "Opens (or refreshes) the customer's recent orders as a second surface below the profile.",
      inputSchema: { customerId: z.string() },
      _meta: appOnly,
    },
    async ({ customerId }) => {
      const customer = await deps.customers.get(customerId);
      if (!customer) return toolResult({ text: `No customer with id ${customerId}.`, isError: true });
      const orders = await deps.orders.recentForCustomer(customerId, RECENT_LIMIT);
      const structured: ShowOrdersOutput = { customerId, count: orders.length };
      return toolResult({
        text: `Showing ${orders.length} recent order(s) for ${customer.fullName}.`,
        a2ui: deps.ordersSurface.open(customerId, orders),
        structured: structured as unknown as Record<string, unknown>,
      });
    },
  );

  registerAppTool(
    server,
    TOOLS.hideOrders,
    {
      description: 'Closes the recent orders surface. The profile surface is not affected.',
      inputSchema: { customerId: z.string().optional() },
      _meta: appOnly,
    },
    async () => toolResult({ text: 'Closed recent orders.', a2ui: deps.ordersSurface.close() }),
  );
}
