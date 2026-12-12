import { describe, expect, it } from 'vitest';
import { extractA2uiMessages, type A2uiMessage } from '@a2i/contracts';
import { toolResult } from '../src/mcp/deps.js';

const msgs = [{ version: 'v1.0', deleteSurface: { surfaceId: 'customer-profile' } }] as unknown as A2uiMessage[];

// Claude hands the app a tool result without embedded `resource` blocks; only
// text and structuredContent survive. The A2UI payload must ride in structuredContent.
describe('toolResult: A2UI payload reaches hosts that drop embedded resources', () => {
  it('carries the A2UI messages in structuredContent.a2ui', () => {
    const r = toolResult({ text: 'hi', a2ui: msgs, structured: { brandTheme: 'holiday' } });
    expect(r.structuredContent).toEqual({ brandTheme: 'holiday', a2ui: msgs });
  });

  it('extracts the messages when the resource block has been stripped', () => {
    const r = toolResult({ text: 'hi', a2ui: msgs });
    const stripped = { ...r, content: r.content.filter((b) => b.type !== 'resource') };
    expect(extractA2uiMessages(stripped)).toEqual(msgs);
  });

  it('does not read the payload twice when both channels are present', () => {
    expect(extractA2uiMessages(toolResult({ text: 'hi', a2ui: msgs }))).toEqual(msgs);
  });

  it('leaves results without A2UI unchanged', () => {
    expect(toolResult({ text: 'ok', structured: { ok: true } }).structuredContent).toEqual({ ok: true });
  });
});
