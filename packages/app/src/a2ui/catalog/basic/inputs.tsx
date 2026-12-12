import { useId, useState } from 'react';
import { createComponentImplementation } from '@a2ui/react';
import { ChoicePickerApi, TextFieldApi } from '@a2ui/web_core/v1_0';

/**
 * Basic-catalog inputs. Values are two-way bound to the A2UI data model
 * (`setValue`), and `@checks` results arrive as `isValid` / `validationErrors`.
 * Errors show once the user has left the field, so an empty form isn't red.
 */
export const TextField = createComponentImplementation(TextFieldApi, ({ props }) => {
  const id = useId();
  const [touched, setTouched] = useState(false);
  const errors = touched && props.isValid === false ? props.validationErrors ?? [] : [];
  const type = props.variant === 'obscured' ? 'password' : props.variant === 'number' ? 'number' : 'text';

  return (
    <div className={`cp-field${errors.length ? ' cp-field-invalid' : ''}`}>
      <label htmlFor={id}>{String(props.label ?? '')}</label>
      {props.variant === 'longText' ? (
        <textarea
          id={id}
          value={String(props.value ?? '')}
          placeholder={props.placeholder ? String(props.placeholder) : undefined}
          onChange={(e) => props.setValue(e.target.value)}
          onBlur={() => setTouched(true)}
        />
      ) : (
        <input
          id={id}
          type={type}
          value={String(props.value ?? '')}
          placeholder={props.placeholder ? String(props.placeholder) : undefined}
          aria-invalid={errors.length > 0}
          onChange={(e) => props.setValue(e.target.value)}
          onBlur={() => setTouched(true)}
        />
      )}
      {errors.map((e) => (
        <span key={e} className="cp-field-error">
          {e}
        </span>
      ))}
    </div>
  );
});

/** Mutually exclusive pickers render as a native <select>; multiple selection as checkboxes. */
export const ChoicePicker = createComponentImplementation(ChoicePickerApi, ({ props }) => {
  const id = useId();
  const [touched, setTouched] = useState(false);
  const selected = Array.isArray(props.value) ? (props.value as string[]) : [];
  const options = (props.options ?? []) as { label: unknown; value: string }[];
  const errors = touched && props.isValid === false ? props.validationErrors ?? [] : [];

  if (props.variant === 'multipleSelection') {
    return (
      <fieldset className="cp-field">
        <legend>{String(props.label ?? '')}</legend>
        {options.map((o) => (
          <label key={o.value} className="cp-check">
            <input
              type="checkbox"
              checked={selected.includes(o.value)}
              onChange={(e) =>
                props.setValue(e.target.checked ? [...selected, o.value] : selected.filter((v) => v !== o.value))
              }
            />
            {String(o.label)}
          </label>
        ))}
      </fieldset>
    );
  }

  return (
    <div className={`cp-field${errors.length ? ' cp-field-invalid' : ''}`}>
      <label htmlFor={id}>{String(props.label ?? '')}</label>
      <select
        id={id}
        value={selected[0] ?? ''}
        onChange={(e) => props.setValue(e.target.value ? [e.target.value] : [])}
        onBlur={() => setTouched(true)}
      >
        <option value="">Select…</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {String(o.label)}
          </option>
        ))}
      </select>
      {errors.map((e) => (
        <span key={e} className="cp-field-error">
          {e}
        </span>
      ))}
    </div>
  );
});
