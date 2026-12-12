import { describe, expect, it } from 'vitest';
import { appResourceUri } from '../src/mcp/deps.js';

// Claude caches the ui:// resource by URI and never re-reads it, so a rebuilt
// bundle must be published under a new URI.
describe('appResourceUri: content-addressed so hosts cannot serve a stale bundle', () => {
  it('changes when the bundle changes', () => {
    expect(appResourceUri('<html>v1</html>')).not.toBe(appResourceUri('<html>v2</html>'));
  });

  it('is stable for the same bundle (every stateless request agrees)', () => {
    expect(appResourceUri('<html>v1</html>')).toBe(appResourceUri('<html>v1</html>'));
  });

  it('stays a ui://customer-profile/app URI', () => {
    expect(appResourceUri('<html>v1</html>')).toMatch(/^ui:\/\/customer-profile\/app\/[0-9a-f]{12}$/);
  });
});
