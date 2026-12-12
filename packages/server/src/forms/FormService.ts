import { z } from 'zod';
import {
  type CheckResult,
  type FieldErrors,
  type FieldUiSpec,
  type JsonSchemaObject,
  type SubmitResult,
} from '@a2i/contracts';
import type { FieldUiMeta, FormContext, FormDefinition, RemoteCheck, SubmitMeta } from './defineForm.js';
import { mergeErrors, toFieldErrors } from '../validation/toFieldErrors.js';
import { runServerRules } from '../validation/serverRules.js';

export type ValidationOutcome<T> = { ok: true; values: T } | { ok: false; fieldErrors: FieldErrors };

/**
 * Form as a service: one instance per FormDefinition.
 * MCP tool handlers and A2UI strategies are thin wrappers around it.
 */
export class FormService<S extends z.ZodObject> {
  private readonly idempotency = new Map<string, SubmitResult<unknown>>();
  private cachedSchema?: JsonSchemaObject;
  private cachedFields?: { name: string; meta: FieldUiMeta; required: boolean }[];

  constructor(readonly def: FormDefinition<S>) {}

  /** Tier 1 as JSON Schema, with the UI metadata stripped out. */
  jsonSchema(): JsonSchemaObject {
    this.cachedSchema ??= z.toJSONSchema(this.def.schema, {
      target: 'draft-2020-12',
      override: (ctx) => {
        delete (ctx.jsonSchema as Record<string, unknown>).ui;
      },
    }) as JsonSchemaObject;
    return this.cachedSchema;
  }

  /** Every field with its UI metadata, in declaration order, nested objects flattened. */
  fieldsWithMeta(): { name: string; meta: FieldUiMeta; required: boolean }[] {
    if (this.cachedFields) return this.cachedFields;
    const out: { name: string; meta: FieldUiMeta; required: boolean }[] = [];
    const walk = (shape: z.ZodRawShape, prefix: string) => {
      for (const [key, field] of Object.entries(shape)) {
        const name = prefix ? `${prefix}.${key}` : key;
        if (field instanceof z.ZodObject) {
          walk(field.shape, name);
          continue;
        }
        const meta = (field as z.ZodType).meta() as { ui?: FieldUiMeta } | undefined;
        if (!meta?.ui) throw new Error(`Field "${name}" in form "${this.def.id}" has no ui metadata`);
        out.push({ name, meta: meta.ui, required: !(field as z.ZodType).safeParse(undefined).success });
      }
    };
    walk(this.def.schema.shape, '');
    this.cachedFields = out;
    return out;
  }

  /** UI specs for the client: names, labels, widgets, and remote-check *references*. */
  fieldSpecs(): FieldUiSpec[] {
    return this.fieldsWithMeta().map(({ name, meta }) => {
      const check = meta.remoteCheck ? this.remoteCheck(meta.remoteCheck) : undefined;
      return {
        name,
        label: meta.label,
        widget: meta.widget,
        group: meta.group,
        placeholder: meta.placeholder,
        options: meta.options,
        messages: meta.messages,
        remoteCheck: check ? { tool: check.name, args: check.clientArgs } : undefined,
      };
    });
  }

  remoteCheck(name: string): RemoteCheck<z.infer<S>> {
    const check = this.def.remoteChecks.find((c) => c.name === name);
    if (!check) throw new Error(`Unknown remote check "${name}"`);
    return check;
  }

  /** Tier 2 on demand (the app calls this on blur through an app-only tool). */
  async check(name: string, args: Record<string, unknown>, ctx: FormContext): Promise<CheckResult> {
    return this.remoteCheck(name).run(args, ctx);
  }

  /** All three tiers, in order. Remote checks and rules run only on schema-valid values. */
  async validate(raw: unknown, meta: SubmitMeta, ctx: FormContext): Promise<ValidationOutcome<z.infer<S>>> {
    const parsed = this.def.schema.safeParse(raw);
    if (!parsed.success) return { ok: false, fieldErrors: toFieldErrors(parsed.error) };
    const values = parsed.data as z.infer<S>;

    const remote: FieldErrors = {};
    await Promise.all(
      this.def.remoteChecks.map(async (c) => {
        const r = await c.run(c.argsFromValues(values, meta), ctx);
        if (!r.valid) remote[c.field] = r.message ?? 'Invalid value';
      }),
    );
    const rules = await runServerRules(this.def.serverRules, values, meta, ctx);
    const errors = mergeErrors(rules?._form ? { _form: rules._form } : null, remote, rules);
    return errors ? { ok: false, fieldErrors: errors } : { ok: true, values };
  }

  /** Validate, then persist. Idempotent per key, so double clicks and host retries are safe. */
  async submit(
    input: { values: unknown; meta: SubmitMeta; idempotencyKey?: string },
    ctx: FormContext,
  ): Promise<SubmitResult<unknown>> {
    const key = input.idempotencyKey ? `${input.meta.customerId}:${input.idempotencyKey}` : undefined;
    const previous = key ? this.idempotency.get(key) : undefined;
    if (previous) return previous;

    const outcome = await this.validate(input.values, input.meta, ctx);
    const result: SubmitResult<unknown> = outcome.ok
      ? await this.def.persist(outcome.values, input.meta, ctx)
      : { ok: false, fieldErrors: outcome.fieldErrors };

    if (key && result.ok) this.idempotency.set(key, result);
    return result;
  }
}
