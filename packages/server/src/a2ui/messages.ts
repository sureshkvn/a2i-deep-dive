import {
  A2UI_VERSION,
  type A2uiCall,
  type A2uiCheckRule,
  type A2uiComponent,
  type A2uiMessage,
  type A2uiPath,
} from '@a2i/contracts';

/** Typed builders so tool handlers never hand-write A2UI JSON. */
export const a2ui = {
  createSurface(surfaceId: string, catalogId: string, components?: A2uiComponent[], dataModel?: Record<string, unknown>): A2uiMessage {
    return { version: A2UI_VERSION, createSurface: { surfaceId, catalogId, components, dataModel } };
  },
  updateComponents(surfaceId: string, components: A2uiComponent[]): A2uiMessage {
    return { version: A2UI_VERSION, updateComponents: { surfaceId, components } };
  },
  updateDataModel(surfaceId: string, path: string, value: unknown): A2uiMessage {
    return { version: A2UI_VERSION, updateDataModel: { surfaceId, path, value } };
  },
  deleteSurface(surfaceId: string): A2uiMessage {
    return { version: A2UI_VERSION, deleteSurface: { surfaceId } };
  },
};

export const path = (pointer: string): A2uiPath => ({ '@path': pointer });

export const call = (name: string, args: Record<string, unknown>): A2uiCall => ({ '@call': name, args });

/** `formatString` interpolation, e.g. `fmt('## ${/customer/fullName}')`. */
export const fmt = (template: string): A2uiCall => call('formatString', { value: template });

export const check = (condition: A2uiCall, message: string): A2uiCheckRule => ({ condition, message });

/** Basic-catalog component helpers (A2UI v1.0 basic catalog prop names). */
export const ui = {
  text: (id: string, text: string | A2uiPath | A2uiCall, variant?: 'body' | 'caption'): A2uiComponent => ({
    id,
    component: 'Text',
    text,
    ...(variant ? { variant } : {}),
  }),
  column: (id: string, children: string[], extra: Record<string, unknown> = {}): A2uiComponent => ({
    id,
    component: 'Column',
    children,
    ...extra,
  }),
  row: (id: string, children: string[], extra: Record<string, unknown> = {}): A2uiComponent => ({
    id,
    component: 'Row',
    children,
    ...extra,
  }),
  card: (id: string, child: string): A2uiComponent => ({ id, component: 'Card', child }),
  divider: (id: string): A2uiComponent => ({ id, component: 'Divider' }),
  button: (
    id: string,
    child: string,
    event: { name: string; context?: Record<string, unknown> },
    extra: { variant?: 'default' | 'primary' | 'borderless'; checks?: A2uiCheckRule[] } = {},
  ): A2uiComponent => ({
    id,
    component: 'Button',
    child,
    action: { event },
    ...(extra.variant ? { variant: extra.variant } : {}),
    ...(extra.checks?.length ? { '@checks': extra.checks } : {}),
  }),
};
