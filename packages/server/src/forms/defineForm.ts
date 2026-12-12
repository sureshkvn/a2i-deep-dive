import type { z } from 'zod';
import type { CheckResult, FieldErrors, FieldWidget, SubmitResult } from '@a2i/contracts';
import type { CustomerRepository, EmailChangeLog } from '../domain/CustomerRepository.js';

/**
 * UI metadata attached to each zod field with `.meta({ ui: {...} })`.
 * It is read by the A2UI strategies; it never affects validation.
 */
export interface FieldUiMeta {
  label: string;
  widget: FieldWidget;
  group?: string;
  placeholder?: string;
  options?: { label: string; value: string }[];
  /** Name of a RemoteCheck (= app-only tool name) to run when the field loses focus. */
  remoteCheck?: string;
  /** Friendly messages per JSON Schema keyword, shared with the zod messages. */
  messages?: Partial<Record<MessageKeyword, string>>;
}

export type MessageKeyword = 'required' | 'minLength' | 'maxLength' | 'pattern' | 'format' | 'enum';

/** Everything a validation step may need. Built per request by the composition root. */
export interface FormContext {
  /** Who is calling. The spike simulates identity; see README. */
  callerId: string;
  now: Date;
  customers: CustomerRepository;
  emailChanges: EmailChangeLog;
}

/** Identifies the record being edited (not part of the editable values). */
export interface SubmitMeta {
  customerId: string;
  /** Record version the form was opened with (optimistic concurrency). */
  version: number;
}

/** Tier 2: a check that needs server data, exposed as an app-only MCP tool. */
export interface RemoteCheck<TValues> {
  /** Also the MCP tool name. */
  name: string;
  description: string;
  /** zod shape of the tool's input. */
  inputShape: Record<string, z.ZodType>;
  /** JSON Pointer of the field the result is reported on. */
  field: string;
  /** How the client builds arguments: arg -> form field name, or `=literal`. */
  clientArgs: Record<string, string>;
  /** How the server builds the same arguments on submit (checks always re-run). */
  argsFromValues(values: TValues, meta: SubmitMeta): Record<string, unknown>;
  run(args: Record<string, unknown>, ctx: FormContext): Promise<CheckResult>;
}

/** Tier 3: a rule that never leaves the server. Returns errors or null. */
export interface ServerRule<TValues> {
  name: string;
  run(values: TValues, meta: SubmitMeta, ctx: FormContext): Promise<FieldErrors | null>;
}

export interface FormDefinition<S extends z.ZodObject = z.ZodObject> {
  id: string;
  title: string;
  /** Tier 1, and the single source of truth for the form's shape. */
  schema: S;
  /** App-only MCP tool that submits the form. */
  submitTool: string;
  remoteChecks: RemoteCheck<z.infer<S>>[];
  serverRules: ServerRule<z.infer<S>>[];
  /** Persists valid values. Runs only after all three tiers pass. */
  persist(values: z.infer<S>, meta: SubmitMeta, ctx: FormContext): Promise<SubmitResult<unknown>>;
  /** Initial values for the edit view. */
  load(customerId: string, ctx: FormContext): Promise<{ values: z.infer<S>; version: number } | undefined>;
}

/** Identity helper that keeps the generic types tied together. */
export function defineForm<S extends z.ZodObject>(def: FormDefinition<S>): FormDefinition<S> {
  return def;
}

/**
 * One place to word validation messages. The same strings feed the zod schema
 * (server-side tier 1) and the client's JSON Schema validator via `ui.messages`.
 */
export function messagesFor(label: string, extra: Partial<Record<MessageKeyword, string>> = {}) {
  return {
    required: `${label} is required`,
    minLength: `${label} is too short`,
    maxLength: `${label} is too long`,
    pattern: `${label} has an invalid format`,
    format: `${label} has an invalid format`,
    enum: `Choose a ${label.toLowerCase()} from the list`,
    ...extra,
  } satisfies Record<MessageKeyword, string>;
}
