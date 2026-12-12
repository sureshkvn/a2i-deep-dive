import type { FieldErrors as RhfFieldErrors, FieldValues, Resolver } from 'react-hook-form';
import { pointerToFieldName } from '@a2i/contracts';
import type { JsonSchemaValidator } from '../../../validation/jsonSchemaValidation.js';

/**
 * Tier 1 as a react-hook-form resolver: the server's JSON Schema, validated
 * in the browser with no network call. Errors are keyed the same way the
 * server keys them, so client and server messages land on the same fields.
 */
export function jsonSchemaResolver<T extends FieldValues>(validator: JsonSchemaValidator): Resolver<T> {
  return async (values) => {
    const errors = validator.validate(values);
    const entries = Object.entries(errors).filter(([k]) => k !== '/');
    if (!entries.length) return { values, errors: {} };

    const tree: Record<string, unknown> = {};
    for (const [pointer, message] of entries) {
      const parts = pointerToFieldName(pointer).split('.');
      let node = tree;
      parts.forEach((part, i) => {
        if (i === parts.length - 1) node[part] = { type: 'schema', message };
        else node = (node[part] ??= {}) as Record<string, unknown>;
      });
    }
    return { values: {}, errors: tree as RhfFieldErrors<T> };
  };
}
