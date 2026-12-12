import { Validator, type OutputUnit, type Schema } from '@cfworker/json-schema';
import type { FieldErrors, FieldUiSpec, JsonSchemaObject } from '@a2i/contracts';

/**
 * Tier 1 in the browser. `@cfworker/json-schema` interprets the schema
 * instead of compiling it with `new Function`, so it runs under the strict
 * CSP of an MCP App iframe (Ajv's default mode would not).
 */
export class JsonSchemaValidator {
  private readonly validator: Validator;
  private readonly messages = new Map<string, Record<string, string>>();

  constructor(schema: JsonSchemaObject, fields: FieldUiSpec[] = []) {
    this.validator = new Validator(schema as Schema, '2020-12', false);
    for (const f of fields) if (f.messages) this.messages.set('/' + f.name.split('.').join('/'), f.messages);
  }

  /** Returns errors keyed by JSON Pointer (`/address/city`), first error per field. */
  validate(values: unknown): FieldErrors {
    const result = this.validator.validate(values);
    const errors: FieldErrors = {};
    for (const unit of result.errors) {
      const mapped = this.map(unit);
      if (mapped && !errors[mapped.pointer]) errors[mapped.pointer] = mapped.message;
    }
    return errors;
  }

  private map(unit: OutputUnit): { pointer: string; message: string } | undefined {
    const keyword = unit.keyword;
    // Wrapper keywords only say "a child failed"; the child unit carries the detail.
    if (['properties', 'allOf', 'anyOf', 'oneOf', '$ref', 'items', 'additionalProperties'].includes(keyword)) return undefined;
    let pointer = unit.instanceLocation.replace(/^#/, '') || '/';
    if (keyword === 'required') {
      const prop = /"([^"]+)"/.exec(unit.error)?.[1];
      if (!prop) return undefined;
      pointer = (pointer === '/' ? '' : pointer) + '/' + prop;
    }
    const custom = this.messages.get(pointer)?.[keyword];
    return { pointer, message: custom ?? unit.error };
  }
}
