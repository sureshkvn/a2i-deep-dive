// The `-with-deps` entry bundles the SDK pieces the App needs, so the app does not
// pull in the server SDK's peer dependencies (and their zod v4) at all.
import { App } from '@modelcontextprotocol/ext-apps/app-with-deps';
import {
  BufferedEmitter,
  toOutcome,
  type HostContextSnapshot,
  type ServerGateway,
  type ToolOutcome,
} from './ServerGateway.js';

/** Adapter: ServerGateway over the MCP Apps `App` (postMessage to the host). */
export class McpServerGateway implements ServerGateway {
  readonly kind = 'mcp' as const;
  private readonly app: App;
  private readonly results = new BufferedEmitter<ToolOutcome>();
  private readonly contextListeners = new Set<(ctx: HostContextSnapshot) => void>();
  private hostContext: HostContextSnapshot | undefined;

  private constructor() {
    this.app = new App({ name: 'customer-profile', version: '0.1.0' }, {});
    // Register handlers BEFORE connect(): the host sends the entry tool's
    // result right after the handshake, and it would otherwise be missed.
    this.app.ontoolresult = (params) => this.results.emit(toOutcome(params));
    this.app.onhostcontextchanged = (params) => {
      this.hostContext = { ...this.hostContext, ...(params as HostContextSnapshot) };
      this.contextListeners.forEach((l) => l(this.hostContext!));
    };
  }

  static async connect(): Promise<McpServerGateway> {
    const gateway = new McpServerGateway();
    await gateway.app.connect();
    gateway.hostContext = gateway.app.getHostContext() as HostContextSnapshot | undefined;
    gateway.app.setupSizeChangedNotifications();
    return gateway;
  }

  async call<T = Record<string, unknown>>(tool: string, args: Record<string, unknown>): Promise<ToolOutcome<T>> {
    const result = await this.app.callServerTool({ name: tool, arguments: args });
    return toOutcome<T>(result);
  }

  async notifyModel(summary: string): Promise<void> {
    try {
      await this.app.updateModelContext({ content: [{ type: 'text', text: summary }] });
    } catch (err) {
      // Not every host supports ui/update-model-context; the UI keeps working.
      console.warn('updateModelContext not supported by this host', err);
    }
  }

  onToolResult(listener: (outcome: ToolOutcome) => void): () => void {
    return this.results.subscribe(listener);
  }

  getHostContext(): HostContextSnapshot | undefined {
    return this.hostContext;
  }

  onHostContextChanged(listener: (ctx: HostContextSnapshot) => void): () => void {
    this.contextListeners.add(listener);
    return () => this.contextListeners.delete(listener);
  }
}
