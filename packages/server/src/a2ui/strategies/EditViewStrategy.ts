import type { z } from 'zod';
import type { A2uiComponent, CatalogVariant, FieldErrors } from '@a2i/contracts';
import type { FormService } from '../../forms/FormService.js';

export interface EditViewInput<S extends z.ZodObject> {
  service: FormService<S>;
  customerId: string;
  version: number;
  values: z.infer<S>;
  surfaceId: string;
}

/**
 * Strategy (adapter) that turns a FormDefinition into A2UI for one catalog.
 * The root component of every strategy's output has the id `edit`.
 */
export interface EditViewStrategy {
  readonly variant: CatalogVariant;
  readonly catalogId: string;
  components<S extends z.ZodObject>(input: EditViewInput<S>): A2uiComponent[];
  /** What goes under `/form` in the data model when the edit view opens. */
  formData<S extends z.ZodObject>(input: EditViewInput<S>): Record<string, unknown>;
  /** Whether this variant shows errors through the data model (vs. structuredContent). */
  readonly errorsInDataModel: boolean;
}

/** `{ "/address/city": "x", "_form": "y" }` -> `{ address: { city: "x" }, _form: "y" }` */
export function errorsToTree(errors: FieldErrors): Record<string, unknown> {
  const tree: Record<string, unknown> = {};
  for (const [key, message] of Object.entries(errors)) {
    const parts = key.startsWith('/') ? key.slice(1).split('/') : [key];
    let node = tree;
    parts.forEach((part, i) => {
      if (i === parts.length - 1) node[part] = message;
      else node = (node[part] ??= {}) as Record<string, unknown>;
    });
  }
  return tree;
}
