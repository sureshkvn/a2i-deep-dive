import type { FieldErrors } from '@a2i/contracts';
import type { FormContext, ServerRule, SubmitMeta } from '../forms/defineForm.js';
import { mergeErrors } from './toFieldErrors.js';

/**
 * Runs tier-3 rules in order. A rule that reports a form-level error
 * (`_form`, e.g. "not your profile") stops the chain: later rules would
 * only add noise to a submit that can't succeed anyway.
 */
export async function runServerRules<T>(
  rules: ServerRule<T>[],
  values: T,
  meta: SubmitMeta,
  ctx: FormContext,
): Promise<FieldErrors | null> {
  let errors: FieldErrors | null = null;
  for (const rule of rules) {
    const result = await rule.run(values, meta, ctx);
    errors = mergeErrors(errors, result);
    if (result?._form) break;
  }
  return errors;
}
