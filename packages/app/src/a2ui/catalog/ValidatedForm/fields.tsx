import type { FieldError, UseFormRegisterReturn } from 'react-hook-form';
import type { FieldUiSpec } from '@a2i/contracts';

interface FieldProps {
  spec: FieldUiSpec;
  registration: UseFormRegisterReturn;
  error?: FieldError;
  pending?: boolean;
  hint?: string;
}

const inputType: Record<string, string> = { text: 'text', email: 'email', tel: 'tel' };

/** One field: label, input, and whichever tier currently has something to say. */
export function FormField({ spec, registration, error, pending, hint }: FieldProps) {
  const id = `vf-${spec.name.replace(/\./g, '-')}`;
  const tier = error?.type === 'remote' ? 'remote' : error?.type === 'server' ? 'server' : 'schema';
  return (
    <div className={`cp-field${error ? ' cp-field-invalid' : ''}`}>
      <label htmlFor={id}>{spec.label}</label>
      {spec.widget === 'select' ? (
        <select id={id} aria-invalid={!!error} {...registration}>
          <option value="">Select…</option>
          {spec.options?.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      ) : (
        <input
          id={id}
          type={inputType[spec.widget] ?? 'text'}
          placeholder={spec.placeholder}
          aria-invalid={!!error}
          autoComplete="off"
          {...registration}
        />
      )}
      {pending && <span className="cp-field-pending">Checking…</span>}
      {error && (
        <span className="cp-field-error" data-tier={tier} title={`Reported by the ${tier} tier`}>
          {error.message}
        </span>
      )}
      {!error && hint && <span className="cp-field-hint">Will be saved as {hint}</span>}
    </div>
  );
}
