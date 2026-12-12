import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import { BRAND_THEMES, CATALOG_VARIANTS, TOOLS, type OpenProfileOutput } from '@a2i/contracts';
import { decideTheme } from '../theme/themePolicy.js';
import { toolResult, type ServerDeps } from './deps.js';

/** The only tool the model sees. It opens the profile card. */
export function registerEntryTool(server: McpServer, deps: ServerDeps, appUri: string): void {
  registerAppTool(
    server,
    TOOLS.openProfile,
    {
      title: 'Open customer profile',
      description:
        "Shows a customer's profile card (name, address, email, phone) with an Edit button. " +
        'Optional: theme ("holiday", "summer" or "default") when the user asks for a look; ' +
        'catalog "basic" to render the edit form with stock A2UI components instead of the custom form.',
      inputSchema: {
        customerId: z.string().optional().describe('Customer id, e.g. C-1001. Defaults to the signed-in customer.'),
        theme: z.enum(BRAND_THEMES).optional().describe('Brand theme requested by the user'),
        catalog: z.enum(CATALOG_VARIANTS).optional().describe('Form rendering: custom (default) or basic'),
      },
      _meta: { ui: { resourceUri: appUri, visibility: ['model'] } },
    },
    async ({ customerId, theme, catalog }) => {
      const id = customerId ?? deps.callerId;
      const customer = await deps.customers.get(id);
      if (!customer) return toolResult({ text: `No customer with id ${id}.`, isError: true });

      const variant = catalog ?? 'custom';
      const decision = decideTheme(theme, customer, deps.now());
      const structured: OpenProfileOutput = {
        customerId: id,
        catalog: variant,
        brandTheme: decision.theme,
        brandThemeSource: decision.source,
      };
      const a = customer.address;
      return toolResult({
        text:
          `Customer profile ${customer.id}: ${customer.fullName}, ${customer.email}, ${customer.phone}, ` +
          `${a.line1}${a.line2 ? ', ' + a.line2 : ''}, ${a.city}, ${a.state} ${a.postalCode}. ` +
          `The card is shown in the app; the user can edit it there.`,
        a2ui: deps.surface.open(customer, variant),
        structured: structured as unknown as Record<string, unknown>,
      });
    },
  );
}
