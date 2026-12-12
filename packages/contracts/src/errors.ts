/**
 * One error contract for every validation tier.
 *
 * Keys are JSON Pointers into the form values (`/email`, `/address/postalCode`),
 * or `_form` for errors that belong to the whole form (stale version, not allowed).
 */
export type FieldErrors = Record<string, string>;

export const FORM_ERROR_KEY = '_form';

export interface SubmitSuccess<T = unknown> {
  ok: true;
  value: T;
}

export interface SubmitFailure {
  ok: false;
  fieldErrors: FieldErrors;
}

export type SubmitResult<T = unknown> = SubmitSuccess<T> | SubmitFailure;

/** Result of a remote (tier 2) check. */
export interface CheckResult {
  valid: boolean;
  message?: string;
  /** Optional normalized value, e.g. a phone number in E.164. */
  normalized?: string;
}

/** `/address/postalCode` -> `address.postalCode` (react-hook-form field name). */
export function pointerToFieldName(pointer: string): string {
  return pointer.replace(/^\//, '').split('/').join('.');
}

/** `address.postalCode` -> `/address/postalCode`. */
export function fieldNameToPointer(name: string): string {
  return '/' + name.split('.').join('/');
}
