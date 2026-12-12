import { describe, expect, it } from 'vitest';
import { MessageProcessor } from '@a2ui/web_core/v1_0';
import type { A2uiMessage } from '@a2i/contracts';
import { catalogs } from '../src/a2ui/catalog/profileCatalog.js';
import openCustom from '../src/dev/fixtures/open-custom.json';
import openBasic from '../src/dev/fixtures/open-basic.json';
import editCustom from '../src/dev/fixtures/edit-custom.json';
import editBasic from '../src/dev/fixtures/edit-basic.json';

/**
 * Feeds the payloads recorded from the real server (`pnpm fixtures`) through
 * @a2ui/web_core's v1.0 MessageProcessor with strict validation, using our
 * catalogs. Catches anything the server emits that a v1.0 renderer would reject.
 */
describe('server A2UI payloads are valid A2UI v1.0 for our catalogs', () => {
  const cases: [string, A2uiMessage[], A2uiMessage[]][] = [
    ['custom', openCustom as A2uiMessage[], editCustom as A2uiMessage[]],
    ['basic', openBasic as A2uiMessage[], editBasic as A2uiMessage[]],
  ];
  for (const [variant, open, edit] of cases) {
    it(`${variant}: open, then switch to the edit view`, () => {
      const errors: unknown[] = [];
      const p = new MessageProcessor(catalogs, () => {}, { version: 'v1.0', errorHandler: (e) => errors.push(e) });
      expect(() => p.processMessages(open as never)).not.toThrow();
      expect(() => p.processMessages(edit as never)).not.toThrow();
      expect(errors).toEqual([]);
      const surface = [...p.model.surfacesMap.values()][0]!;
      expect(surface.componentsModel.has('edit')).toBe(true);
    });
  }
});
