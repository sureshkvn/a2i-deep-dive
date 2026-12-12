import type { z } from 'zod';
import type { FieldErrors } from '@a2i/contracts';

/** zod issues -> FieldErrors keyed by JSON Pointer (first message per field wins). */
export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = '/' + issue.path.map(String).join('/');
    out[key] ??= issue.message;
  }
  return out;
}

export function mergeErrors(...sets: (FieldErrors | null | undefined)[]): FieldErrors | null {
  const out: FieldErrors = {};
  for (const set of sets) {
    if (!set) continue;
    for (const [k, v] of Object.entries(set)) out[k] ??= v;
  }
  return Object.keys(out).length ? out : null;
}
