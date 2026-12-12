import type { z } from 'zod';
import { PROFILE_CATALOG_ID, TOOLS, type A2uiComponent, type ValidatedFormSpec } from '@a2i/contracts';
import type { EditViewInput, EditViewStrategy } from './EditViewStrategy.js';

/**
 * Custom-catalog rendering: the whole form is ONE `ValidatedForm` component.
 * The client implements it with react-hook-form; this payload carries the
 * JSON Schema (tier 1) and remote-check references (tier 2) only.
 */
export class ValidatedFormStrategy implements EditViewStrategy {
  readonly variant = 'custom' as const;
  readonly catalogId = PROFILE_CATALOG_ID;
  readonly errorsInDataModel = false;

  components<S extends z.ZodObject>(input: EditViewInput<S>): A2uiComponent[] {
    const spec: ValidatedFormSpec = {
      formId: input.service.def.id,
      version: input.version,
      title: input.service.def.title,
      customerId: input.customerId,
      surfaceId: input.surfaceId,
      jsonSchema: input.service.jsonSchema(),
      fields: input.service.fieldSpecs(),
      submitTool: input.service.def.submitTool,
      cancel: {
        tool: TOOLS.switchView,
        args: { customerId: input.customerId, view: 'card', catalog: this.variant },
      },
    };
    return [{ id: 'edit', component: 'ValidatedForm', spec, values: input.values }];
  }

  formData(): Record<string, unknown> {
    return { status: '' };
  }
}
