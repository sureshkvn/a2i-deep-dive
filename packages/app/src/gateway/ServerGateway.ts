import { extractA2uiMessages, type A2uiMessage } from '@a2i/contracts';

/** The part of the MCP Apps host context this app uses. */
export interface HostContextSnapshot {
  theme?: 'light' | 'dark';
  styles?: {
    variables?: Record<string, string | undefined>;
    css?: { fonts?: string };
  };
}

/** A tool result, already split into A2UI messages, structured data and text. */
export interface ToolOutcome<T = Record<string, unknown>> {
  messages: A2uiMessage[];
  data?: T;
  text: string;
  isError: boolean;
}

/**
 * Port: everything the UI needs from "the server" and "the host".
 * Components depend on this interface only, never on the MCP Apps `App`,
 * so the same UI runs inside Claude (McpServerGateway) or in a plain
 * browser and in tests (MockServerGateway).
 */
export interface ServerGateway {
  readonly kind: 'mcp' | 'mock';
  /** Calls an MCP tool on the server (through the host when running as an MCP App). */
  call<T = Record<string, unknown>>(tool: string, args: Record<string, unknown>): Promise<ToolOutcome<T>>;
  /** Tells the model what the user did in the UI, so later chat turns know about it. */
  notifyModel(summary: string): Promise<void>;
  /** Tool results the host pushes on its own (the entry tool's result). Buffered until someone listens. */
  onToolResult(listener: (outcome: ToolOutcome) => void): () => void;
  getHostContext(): HostContextSnapshot | undefined;
  onHostContextChanged(listener: (ctx: HostContextSnapshot) => void): () => void;
}

/** Normalizes an MCP CallToolResult (or the host's tool-result notification) into a ToolOutcome. */
export function toOutcome<T = Record<string, unknown>>(result: {
  content?: unknown[];
  structuredContent?: unknown;
  isError?: boolean;
}): ToolOutcome<T> {
  const text = (result.content ?? [])
    .filter((b): b is { type: 'text'; text: string } => (b as { type?: string })?.type === 'text')
    .map((b) => b.text)
    .join('\n');
  return {
    messages: extractA2uiMessages(result),
    data: result.structuredContent as T | undefined,
    text,
    isError: result.isError === true,
  };
}

/** Small listener set that buffers events until the first listener subscribes. */
export class BufferedEmitter<T> {
  private readonly listeners = new Set<(v: T) => void>();
  private buffer: T[] = [];

  emit(value: T): void {
    if (this.listeners.size === 0) this.buffer.push(value);
    else this.listeners.forEach((l) => l(value));
  }

  subscribe(listener: (v: T) => void): () => void {
    this.listeners.add(listener);
    const pending = this.buffer;
    this.buffer = [];
    pending.forEach(listener);
    return () => this.listeners.delete(listener);
  }
}
