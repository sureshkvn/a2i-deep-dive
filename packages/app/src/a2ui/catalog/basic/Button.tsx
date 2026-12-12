import { useState } from 'react';
import { createComponentImplementation } from '@a2ui/react';
import { ButtonApi } from '@a2ui/web_core/v1_0';

/** A Button whose `@checks` fail is disabled, as the A2UI spec requires. */
export const Button = createComponentImplementation(ButtonApi, ({ props, buildChild }) => {
  const [busy, setBusy] = useState(false);
  const disabled = busy || props.isValid === false;
  const variant = props.variant ?? 'default';

  const onClick = async () => {
    if (!props.action || disabled) return;
    setBusy(true);
    try {
      await props.action();
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      className={`cp-button cp-button-${variant}`}
      disabled={disabled}
      aria-busy={busy}
      title={props.isValid === false ? props.validationErrors?.join('\n') : undefined}
      onClick={onClick}
    >
      {props.child ? buildChild(props.child as string) : null}
    </button>
  );
});
