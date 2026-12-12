import { MessageProcessor, type ActionPayload, type Catalog } from '@a2ui/web_core/v1_0';
import type { ReactCatalogComponent } from '@a2ui/react';
import { TOOLS, type UpdateProfileOutput } from '@a2i/contracts';
import type { ServerGateway, ToolOutcome } from '../gateway/ServerGateway.js';

export interface A2uiRuntime {
  processor: MessageProcessor<ReactCatalogComponent>;
  /** Applies the A2UI messages in a tool result to the surfaces. */
  apply(outcome: ToolOutcome<unknown>): void;
  /** Calls a tool through the gateway, applies its A2UI, and notifies the model after a save. */
  callTool<T = Record<string, unknown>>(tool: string, args: Record<string, unknown>): Promise<ToolOutcome<T>>;
}

/**
 * Wires the A2UI MessageProcessor to the ServerGateway.
 *
 * A2UI button events are routed to MCP tools by convention:
 * `event.name` is the app-only tool name and `event.context` its arguments.
 */
export function createA2uiRuntime(
  gateway: ServerGateway,
  catalogs: Catalog<ReactCatalogComponent>[],
): A2uiRuntime {
  const runtime: A2uiRuntime = {
    processor: undefined as unknown as MessageProcessor<ReactCatalogComponent>,

    apply(outcome) {
      if (outcome.messages.length) runtime.processor.processMessages(outcome.messages);
    },

    async callTool<T>(tool: string, args: Record<string, unknown>) {
      const outcome = await gateway.call<T>(tool, args);
      runtime.apply(outcome);
      if (tool === TOOLS.updateProfile) {
        const data = outcome.data as UpdateProfileOutput | undefined;
        if (data?.ok) void gateway.notifyModel(data.summary);
      }
      return outcome;
    },
  };

  const onAction = async (action: ActionPayload) => {
    // One key per click: a retried tools/call for the same click is deduplicated by the server.
    const args = { ...action.context, idempotencyKey: crypto.randomUUID() };
    try {
      await runtime.callTool(action.name, args);
    } catch (err) {
      console.error(`Action ${action.name} failed`, err);
    }
  };

  runtime.processor = new MessageProcessor<ReactCatalogComponent>(catalogs, onAction, {
    version: 'v1.0',
    errorHandler: (e) => console.warn('[a2ui] processing error', e),
  });
  return runtime;
}
