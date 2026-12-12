import type { z } from 'zod';
import {
  BASIC_CATALOG_ID,
  TOOLS,
  fieldNameToPointer,
  type A2uiCheckRule,
  type A2uiComponent,
} from '@a2i/contracts';
import type { FieldUiMeta } from '../../forms/defineForm.js';
import { call, check, path, ui } from '../messages.js';
import type { EditViewInput, EditViewStrategy } from './EditViewStrategy.js';

type JsonNode = { type?: string; properties?: Record<string, JsonNode>; required?: string[] } & Record<string, unknown>;

/**
 * Basic-catalog rendering: stock A2UI components only, so any A2UI v1.0
 * renderer can draw it. JSON Schema keywords become `@checks`:
 *
 *   required -> required    minLength/maxLength -> length
 *   pattern  -> regex       format: email       -> email
 *
 * Remote checks can't run on blur here (a check can't wait on the server),
 * so they run on submit and their results come back through `/form/errors`.
 */
export class BasicCatalogStrategy implements EditViewStrategy {
  readonly variant = 'basic' as const;
  readonly catalogId = BASIC_CATALOG_ID;
  readonly errorsInDataModel = true;

  components<S extends z.ZodObject>(input: EditViewInput<S>): A2uiComponent[] {
    const schema = input.service.jsonSchema() as JsonNode;
    const fields = input.service.fieldsWithMeta();
    const components: A2uiComponent[] = [];
    const bodyChildren: string[] = ['edit_title', 'edit_form_error'];
    const allChecks: A2uiCheckRule[] = [];

    for (const { name, meta, required } of fields) {
      const id = 'f_' + name.replace(/\./g, '_');
      const valuePath = '/form/values' + fieldNameToPointer(name);
      const checks = this.checksFor(lookup(schema, name), meta, required, valuePath);
      allChecks.push(...checks);

      if (meta.widget === 'select') {
        components.push({
          id,
          component: 'ChoicePicker',
          label: meta.label,
          variant: 'mutuallyExclusive',
          filterable: true,
          options: meta.options ?? [],
          // ChoicePicker values are string lists; the server unwraps on submit.
          value: path(valuePath),
          ...(checks.length ? { '@checks': checks } : {}),
        });
      } else {
        components.push({
          id,
          component: 'TextField',
          label: meta.label,
          value: path(valuePath),
          variant: 'shortText',
          ...(meta.placeholder ? { placeholder: meta.placeholder } : {}),
          ...(checks.length ? { '@checks': checks } : {}),
        });
      }
      const errorId = 'e_' + name.replace(/\./g, '_');
      components.push(ui.text(errorId, path('/form/errors' + fieldNameToPointer(name)), 'caption'));
      bodyChildren.push(id, errorId);
    }

    bodyChildren.push('edit_actions');
    components.push(
      ui.card('edit', 'edit_body'),
      ui.column('edit_body', bodyChildren),
      ui.text('edit_title', `## ${input.service.def.title}`),
      ui.text('edit_form_error', path('/form/errors/_form')),
      ui.row('edit_actions', ['edit_cancel', 'edit_save'], { justify: 'end' }),
      ui.button('edit_cancel', 'edit_cancel_label', {
        name: TOOLS.switchView,
        context: { customerId: input.customerId, view: 'card', catalog: this.variant },
      }),
      ui.text('edit_cancel_label', 'Cancel'),
      // The Save button carries every field check, so it stays disabled
      // until the whole form passes tier 1.
      ui.button(
        'edit_save',
        'edit_save_label',
        {
          name: input.service.def.submitTool,
          context: {
            customerId: input.customerId,
            version: path('/form/version'),
            catalog: this.variant,
            values: path('/form/values'),
          },
        },
        { variant: 'primary', checks: allChecks },
      ),
      ui.text('edit_save_label', 'Save'),
    );
    return components;
  }

  formData<S extends z.ZodObject>(input: EditViewInput<S>): Record<string, unknown> {
    const values = structuredClone(input.values) as Record<string, unknown>;
    // ChoicePicker binds to a string list.
    for (const { name, meta } of input.service.fieldsWithMeta()) {
      if (meta.widget !== 'select') continue;
      setAt(values, name, [getAt(values, name)].filter(Boolean));
    }
    return { values, version: input.version, errors: {}, status: '' };
  }

  private checksFor(node: JsonNode | undefined, meta: FieldUiMeta, required: boolean, valuePath: string): A2uiCheckRule[] {
    const value = path(valuePath);
    const msg = meta.messages ?? {};
    const rules: A2uiCheckRule[] = [];
    if (required) rules.push(check(call('required', { value }), msg.required ?? `${meta.label} is required`));
    if (!node) return rules;
    const min = typeof node.minLength === 'number' ? node.minLength : undefined;
    const max = typeof node.maxLength === 'number' ? node.maxLength : undefined;
    if (min !== undefined && min > 1) rules.push(check(call('length', { value, min }), msg.minLength ?? 'Too short'));
    if (max !== undefined) rules.push(check(call('length', { value, max }), msg.maxLength ?? 'Too long'));
    if (node.format === 'email') {
      rules.push(check(call('email', { value }), msg.format ?? 'Invalid email'));
    } else if (typeof node.pattern === 'string') {
      rules.push(check(call('regex', { value, pattern: node.pattern }), msg.pattern ?? 'Invalid format'));
    }
    return rules;
  }
}

function lookup(schema: JsonNode, name: string): JsonNode | undefined {
  let node: JsonNode | undefined = schema;
  for (const part of name.split('.')) node = node?.properties?.[part];
  return node;
}

function getAt(obj: Record<string, unknown>, name: string): unknown {
  return name.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], obj);
}

function setAt(obj: Record<string, unknown>, name: string, value: unknown): void {
  const parts = name.split('.');
  let node = obj;
  parts.slice(0, -1).forEach((p) => (node = (node[p] ??= {}) as Record<string, unknown>));
  node[parts.at(-1)!] = value;
}

/** Undo `formData`'s list wrapping before the values reach FormService. */
export function unwrapSelectValues(values: unknown, selectFields: string[]): unknown {
  if (!values || typeof values !== 'object') return values;
  const copy = structuredClone(values) as Record<string, unknown>;
  for (const name of selectFields) {
    const v = getAt(copy, name);
    if (Array.isArray(v)) setAt(copy, name, v[0]);
  }
  return copy;
}
