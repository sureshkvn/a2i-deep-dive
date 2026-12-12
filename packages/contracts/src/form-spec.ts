/**
 * Props of the custom `ValidatedForm` catalog component.
 *
 * The server generates this from its FormDefinition (zod schema + UI metadata).
 * Only the declarative tier (JSON Schema) and the *names* of remote checks
 * travel to the client. Server-only rules never do.
 */

export type FieldWidget = 'text' | 'email' | 'tel' | 'select';

export interface RemoteCheckRef {
  /** App-only MCP tool to call on blur. */
  tool: string;
  /**
   * How to build the tool's arguments: argument name -> form field name
   * (`address.state`) or `=literal` for a fixed value.
   */
  args: Record<string, string>;
}

export interface FieldUiSpec {
  /** react-hook-form field name, dot-separated for nested values (`address.city`). */
  name: string;
  label: string;
  widget: FieldWidget;
  /** Fields with the same group render together (e.g. the address fieldset). */
  group?: string;
  placeholder?: string;
  options?: { label: string; value: string }[];
  remoteCheck?: RemoteCheckRef;
  /** Friendly messages per JSON Schema keyword (`pattern`, `minLength`, ...). */
  messages?: Record<string, string>;
}

/** A JSON Schema object (draft 2020-12), as produced by `z.toJSONSchema`. */
export type JsonSchemaObject = Record<string, unknown>;

export interface ValidatedFormSpec {
  formId: string;
  version: number;
  title: string;
  customerId: string;
  surfaceId: string;
  jsonSchema: JsonSchemaObject;
  fields: FieldUiSpec[];
  submitTool: string;
  /** Tool + args the Cancel button calls (switches back to the card). */
  cancel: { tool: string; args: Record<string, unknown> };
}
