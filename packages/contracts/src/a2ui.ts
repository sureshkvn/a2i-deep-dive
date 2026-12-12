/**
 * Minimal A2UI v1.0 message types for what this spike emits and consumes.
 * The full schemas live in `@a2ui/web_core/v1_0`; the server deliberately
 * does not depend on web_core, so these are hand-written and kept small.
 */

export const A2UI_VERSION = '1.0' as const;

/** MIME type of an A2UI payload carried as an MCP embedded resource. */
export const A2UI_MIME_TYPE = 'application/a2ui+json';

/** The official A2UI v1.0 basic catalog. */
export const BASIC_CATALOG_ID = 'https://a2ui.org/specification/v1_0/catalogs/basic/catalog.json';

/** Our catalog: the basic components plus the custom `ValidatedForm`. */
export const PROFILE_CATALOG_ID = 'urn:a2i-deep-dive:catalogs:customer-profile:v1';

export const PROFILE_SURFACE_ID = 'customer-profile';

/** A data binding: a JSON Pointer into the surface's data model. */
export interface A2uiPath {
  '@path': string;
}

/** A renderer-side function call, e.g. `{ "@call": "email", "args": { "value": { "@path": "/x" } } }`. */
export interface A2uiCall {
  '@call': string;
  args: Record<string, unknown>;
}

export interface A2uiCheckRule {
  condition: A2uiPath | A2uiCall;
  message?: string;
}

/** A component in the flat adjacency list. Extra keys are component props. */
export interface A2uiComponent {
  id: string;
  component: string;
  [prop: string]: unknown;
}

export interface CreateSurfaceMessage {
  version: typeof A2UI_VERSION;
  createSurface: {
    surfaceId: string;
    catalogId?: string;
    components?: A2uiComponent[];
    dataModel?: Record<string, unknown>;
  };
}

export interface UpdateComponentsMessage {
  version: typeof A2UI_VERSION;
  updateComponents: { surfaceId: string; components: A2uiComponent[] };
}

export interface UpdateDataModelMessage {
  version: typeof A2UI_VERSION;
  updateDataModel: { surfaceId: string; path?: string; value?: unknown };
}

export interface DeleteSurfaceMessage {
  version: typeof A2UI_VERSION;
  deleteSurface: { surfaceId: string };
}

export type A2uiMessage =
  | CreateSurfaceMessage
  | UpdateComponentsMessage
  | UpdateDataModelMessage
  | DeleteSurfaceMessage;

/** Shape of an MCP embedded resource content block (subset). */
interface EmbeddedResourceBlock {
  type: 'resource';
  resource: { uri: string; mimeType?: string; text?: string };
}

/**
 * Pulls A2UI messages out of an MCP tool result: `structuredContent.a2ui` first
 * (the channel MCP Apps hosts such as Claude pass to the app), otherwise embedded
 * `application/a2ui+json` resources in `content`.
 * Used by the app, the mock gateway and the smoke test.
 */
export function extractA2uiMessages(
  result: { content?: unknown[]; structuredContent?: unknown } | undefined,
): A2uiMessage[] {
  const structured = (result?.structuredContent as { a2ui?: unknown } | undefined)?.a2ui;
  if (Array.isArray(structured) && structured.length) return structured as A2uiMessage[];
  const out: A2uiMessage[] = [];
  for (const block of result?.content ?? []) {
    const b = block as Partial<EmbeddedResourceBlock>;
    if (b?.type !== 'resource' || !b.resource?.text) continue;
    const mime = b.resource.mimeType ?? '';
    if (mime !== A2UI_MIME_TYPE && mime !== 'application/json+a2ui') continue;
    const parsed: unknown = JSON.parse(b.resource.text);
    out.push(...((Array.isArray(parsed) ? parsed : [parsed]) as A2uiMessage[]));
  }
  return out;
}
