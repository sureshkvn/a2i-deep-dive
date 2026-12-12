import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/server';
import { registerAppTool } from '@modelcontextprotocol/ext-apps/server';
import {
  BRAND_THEMES,
  CATALOG_VARIANTS,
  FORM_ERROR_KEY,
  TOOLS,
  type Customer,
  type UpdateProfileOutput,
} from '@a2i/contracts';
import { unwrapSelectValues } from '../a2ui/strategies/BasicCatalogStrategy.js';
import { formContext, toolResult, type ServerDeps } from './deps.js';

const appOnly = { ui: { visibility: ['app'] as ('app' | 'model')[] } };

/**
 * App-only tools generated from the FormDefinition and the surface:
 * view switching, one tool per remote check, submit, and the theme preference.
 */
export function registerFormTools(server: McpServer, deps: ServerDeps): void {
  const { form, surface } = deps;

  registerAppTool(
    server,
    TOOLS.switchView,
    {
      description: 'Switches the profile surface between the card and the edit form.',
      inputSchema: {
        customerId: z.string(),
        view: z.enum(['card', 'edit']),
        catalog: z.enum(CATALOG_VARIANTS).default('custom'),
      },
      _meta: appOnly,
    },
    async ({ customerId, view, catalog }) => {
      const ctx = formContext(deps);
      const customer = await deps.customers.get(customerId);
      if (!customer) return toolResult({ text: `No customer with id ${customerId}.`, isError: true });
      if (view === 'card') return toolResult({ text: 'Showing the profile card.', a2ui: surface.card(customer, catalog) });

      const loaded = await form.def.load(customerId, ctx);
      if (!loaded) return toolResult({ text: `No customer with id ${customerId}.`, isError: true });
      return toolResult({
        text: 'Showing the edit form.',
        a2ui: surface.edit(customerId, loaded.version, loaded.values, catalog),
      });
    },
  );

  // Tier 2: one app-only tool per remote check, straight from the definition.
  for (const check of form.def.remoteChecks) {
    registerAppTool(
      server,
      check.name,
      {
        description: check.description,
        inputSchema: check.inputShape,
        outputSchema: { valid: z.boolean(), message: z.string().optional(), normalized: z.string().optional() },
        _meta: appOnly,
      },
      async (args: Record<string, unknown>) => {
        const result = await form.check(check.name, args, formContext(deps));
        return toolResult({ text: JSON.stringify(result), structured: { ...result } });
      },
    );
  }

  // Submit. `values` is deliberately loose: a strict inputSchema would turn tier-1
  // failures into protocol errors instead of field errors the form can show.
  registerAppTool(
    server,
    form.def.submitTool,
    {
      description: 'Validates (all three tiers) and saves the customer profile.',
      inputSchema: {
        customerId: z.string(),
        version: z.coerce.number().int(),
        values: z.record(z.string(), z.unknown()),
        catalog: z.enum(CATALOG_VARIANTS).default('custom'),
        idempotencyKey: z.string().optional(),
      },
      _meta: appOnly,
    },
    async ({ customerId, version, values, catalog, idempotencyKey }) => {
      const ctx = formContext(deps);
      const before = await deps.customers.get(customerId);
      const selectFields = form.fieldsWithMeta().filter((f) => f.meta.widget === 'select').map((f) => f.name);
      const result = await form.submit(
        { values: unwrapSelectValues(values, selectFields), meta: { customerId, version }, idempotencyKey },
        ctx,
      );

      if (!result.ok) {
        const structured: UpdateProfileOutput = { ok: false, fieldErrors: result.fieldErrors };
        const summary = result.fieldErrors[FORM_ERROR_KEY] ?? `${Object.keys(result.fieldErrors).length} field(s) need attention`;
        return toolResult({
          text: `Profile not saved: ${summary}`,
          a2ui: surface.strategy(catalog).errorsInDataModel ? surface.errors(result.fieldErrors) : undefined,
          structured: structured as unknown as Record<string, unknown>,
        });
      }

      const customer = result.value as Customer;
      const summary = describeChanges(before, customer);
      const structured: UpdateProfileOutput = { ok: true, customer, summary };
      return toolResult({
        text: summary,
        a2ui: surface.card(customer, catalog),
        structured: structured as unknown as Record<string, unknown>,
      });
    },
  );

  registerAppTool(
    server,
    TOOLS.setTheme,
    {
      description: "Saves the customer's preferred brand theme (returned as the server hint next time).",
      inputSchema: { theme: z.enum(BRAND_THEMES) },
      _meta: appOnly,
    },
    async ({ theme }) => {
      await deps.customers.setThemePreference(deps.callerId, theme);
      return toolResult({ text: `Theme preference saved: ${theme}`, structured: { ok: true, theme } });
    },
  );
}

function describeChanges(before: Customer | undefined, after: Customer): string {
  if (!before) return `Profile for ${after.fullName} saved.`;
  const changes: string[] = [];
  if (before.fullName !== after.fullName) changes.push(`name to ${after.fullName}`);
  if (before.email !== after.email) changes.push(`email to ${after.email}`);
  if (before.phone !== after.phone) changes.push(`phone to ${after.phone}`);
  if (JSON.stringify(before.address) !== JSON.stringify(after.address)) {
    const a = after.address;
    changes.push(`address to ${a.line1}${a.line2 ? ', ' + a.line2 : ''}, ${a.city}, ${a.state} ${a.postalCode}`);
  }
  return changes.length
    ? `The user updated their profile in the app: changed ${changes.join('; ')}.`
    : 'The user saved their profile in the app without changes.';
}
