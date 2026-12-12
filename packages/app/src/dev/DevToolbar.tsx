import { useState } from 'react';
import type { MockServerGateway } from '../gateway/MockServerGateway.js';

/** Shown only with the mock gateway: imitates host controls and shows model notes. */
export function DevToolbar({ gateway }: { gateway: MockServerGateway }) {
  const [scheme, setScheme] = useState<'light' | 'dark'>(gateway.getHostContext().theme ?? 'light');
  const [note, setNote] = useState('');

  const toggleScheme = () => {
    const next = scheme === 'light' ? 'dark' : 'light';
    gateway.setColorScheme(next);
    setScheme(next);
  };

  return (
    <aside className="cp-dev">
      <strong>Mock host</strong>
      <button type="button" className="cp-chip" onClick={toggleScheme}>
        Host: {scheme}
      </button>
      <button type="button" className="cp-chip" onClick={() => setNote(gateway.lastModelNote || '(nothing yet)')}>
        Last model note
      </button>
      <a className="cp-chip" href="?mock=1&catalog=custom">custom form</a>
      <a className="cp-chip" href="?mock=1&catalog=basic">basic form</a>
      {note && <p className="cp-dev-note">{note}</p>}
    </aside>
  );
}
