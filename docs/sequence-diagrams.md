# Sequence diagrams: Claude vs. the local hosts

The same app bundle and the same server code run in three setups. What changes is who plays the **model** and the **host**, and how a tool call gets from the iframe to the server.

| | Claude | Dev host (`/dev-host`) | Mock gateway (`pnpm dev`, `?mock=1`) |
|---|---|---|---|
| Who calls the entry tool | The model decides, from the chat | You click a button on the page | Nobody: the gateway emits a recorded fixture |
| Host | Claude (web or desktop) | `devHost.ts` with `AppBridge` | None: the app runs in a plain tab |
| Gateway in the app | `McpServerGateway` | `McpServerGateway` | `MockServerGateway` |
| Path from the app to the server | postMessage, then Claude's backend, then the tunnel, then `/mcp` | postMessage, then `Client` on the same origin, then `/mcp` | An in-process method call, with no server |
| Fetching the app HTML | `resources/read` once, then **cached by URI** | `resources/read` on every open | Vite serves it |
| Embedded resource blocks | **Turned into text** before they reach the app | Passed through unchanged | Not applicable |
| `structuredContent` | Passed through | Passed through | Built by the mock |
| `ui/notifications/tool-input` | Sent before the result | Not sent | Not sent |
| `ui/update-model-context` | Added to the model's context for the next turn | Written to the log | Stored in `lastModelNote` |
| Server-side validation (Tier 2 and Tier 3) | Real (`FormService`) | Real (`FormService`) | **Faked** in `MockServerGateway.handle()` |

Each diagram covers four steps: **open** the card, click **Edit**, **blur** the email field (a remote check), and **Save**. Steps that differ from the other setups are highlighted.

---

## 1. Inside Claude

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  box rgb(240,236,228) Claude
    participant M as Model
    participant H as Claude host and backend
  end
  box rgb(228,238,246) App iframe (sandboxed)
    participant GW as McpServerGateway (ext-apps App)
    participant RT as A2uiRuntime and MessageProcessor
    participant UI as React (SurfaceHost, ValidatedForm)
  end
  participant T as cloudflared tunnel
  box rgb(232,244,232) MCP server (stateless, one McpServer per POST)
    participant X as index.ts POST /mcp
    participant TL as tool handler (entryTool, formTools)
    participant FS as FormService
    participant PS as ProfileSurface and strategy
    participant R as CustomerRepository
  end

  rect rgb(255,248,225)
    Note over H,X: When the connector is added or the chat starts (not on every call)
    H->>T: initialize, tools/list
    T->>X: POST /mcp (user agent Claude-User)
    X-->>H: tools, with open_customer_profile _meta.ui.resourceUri = ui://customer-profile/app/hash
  end

  Note over U,R: OPEN
  U->>M: "show my profile"
  M->>H: tool_use open_customer_profile
  H->>T: tools/call open_customer_profile
  T->>X: POST /mcp
  X->>X: createMcpServer(deps), new transport
  X->>TL: handler(customerId, theme, catalog)
  TL->>R: get(callerId)
  R-->>TL: Customer
  TL->>TL: decideTheme(theme, customer, now)
  TL->>PS: open(customer, variant)
  PS-->>TL: createSurface, updateComponents, updateDataModel
  TL->>TL: toolResult(), content text + a2ui resource, structuredContent with a2ui
  TL-->>H: CallToolResult
  H->>M: content blocks as text (the a2ui resource arrives flattened to text)
  rect rgb(255,235,235)
    Note over H: Reads the app HTML only if this URI is not cached
    opt ui:// URI not in cache
      H->>T: resources/read ui://customer-profile/app/hash
      T->>X: POST /mcp
      X-->>H: single-file HTML (about 1.35 MB)
    end
  end
  H->>GW: create the sandboxed iframe and load the HTML
  GW->>GW: main.tsx, McpServerGateway.connect()
  GW->>H: ui/initialize
  H-->>GW: hostContext (theme, styles, displayMode, locale, ...)
  rect rgb(255,235,235)
    H->>GW: ui/notifications/tool-input (arguments)
    H->>GW: ui/notifications/tool-result, content = text blocks, structuredContent intact
  end
  GW->>GW: ontoolresult, toOutcome(), extractA2uiMessages() reads structuredContent.a2ui
  GW->>UI: BufferedEmitter, then App.onToolResult
  UI->>RT: runtime.apply(outcome)
  RT->>RT: processor.processMessages(messages)
  RT-->>UI: surface created, SurfaceHost renders the card
  UI->>UI: setServerHint(brandTheme), BrandThemeProvider

  Note over U,R: EDIT
  U->>UI: clicks Edit profile (A2UI Button)
  UI->>RT: action event, name switch_profile_view
  RT->>GW: runtime.callTool, then gateway.call(tool, args + idempotencyKey)
  GW->>H: tools/call over postMessage (App.callServerTool)
  H->>T: tools/call switch_profile_view
  T->>X: POST /mcp
  X->>TL: handler(customerId, view edit, catalog)
  TL->>R: get(customerId)
  TL->>FS: def.load(customerId, ctx)
  FS-->>TL: values, version
  TL->>PS: edit(customerId, version, values, variant)
  PS->>FS: jsonSchema(), fieldSpecs()
  PS-->>TL: updateDataModel /form, updateComponents with ValidatedForm spec
  TL-->>H: CallToolResult
  H-->>GW: result (the call's response, not a notification)
  GW-->>RT: ToolOutcome
  RT->>RT: processMessages()
  RT-->>UI: ValidatedForm mounts, useForm with jsonSchemaResolver

  Note over U,R: BLUR ON EMAIL (Tier 1 in the browser, then Tier 2 on the server)
  U->>UI: leaves the email field
  UI->>UI: trigger(email), jsonSchemaResolver, JsonSchemaValidator.validate()
  UI->>GW: useRemoteCheck.run(), gateway.call(check_email_available)
  GW->>H: tools/call over postMessage
  H->>T: tools/call check_email_available
  T->>X: POST /mcp
  X->>TL: handler(email, customerId)
  TL->>FS: check(name, args, ctx)
  FS->>R: RemoteCheck.run(), findByEmail(email)
  FS-->>TL: CheckResult
  TL-->>GW: structuredContent valid, message
  GW-->>UI: outcome.data, setError or clearErrors

  Note over U,R: SAVE (all three tiers again on the server)
  U->>UI: clicks Save
  UI->>UI: handleSubmit, Tier 1 again
  UI->>RT: runtime.callTool(update_customer_profile, values, version, idempotencyKey)
  RT->>GW: gateway.call()
  GW->>H: tools/call over postMessage
  H->>T: tools/call update_customer_profile
  T->>X: POST /mcp
  X->>TL: handler()
  TL->>FS: submit(values, meta, idempotencyKey)
  FS->>FS: schema.safeParse (Tier 1)
  FS->>R: every RemoteCheck.run (Tier 2)
  FS->>FS: runServerRules (Tier 3)
  FS->>R: def.persist(), update(id, values, expectedVersion)
  R-->>FS: updated customer (version + 1)
  TL->>PS: card(customer, variant)
  TL-->>H: text summary, a2ui, structuredContent ok, customer, summary
  H-->>GW: result
  GW-->>RT: ToolOutcome
  RT->>RT: processMessages(), card swaps back in
  rect rgb(255,235,235)
    RT->>GW: gateway.notifyModel(summary)
    GW->>H: ui/update-model-context
    H->>M: context for the user's next turn
  end
```

---

## 2. Dev host (`http://localhost:8787/dev-host`)

This is the same app and the same `McpServerGateway`, talking to the real server. The page stands in for both the model and the host, and logs every call it sees.

```mermaid
sequenceDiagram
  autonumber
  actor U as You
  box rgb(240,236,228) devHost.ts (same origin as /mcp)
    participant D as Page (buttons, log)
    participant C as MCP Client
    participant B as AppBridge
  end
  box rgb(228,238,246) App iframe (sandbox allow-scripts)
    participant GW as McpServerGateway
    participant RT as A2uiRuntime and MessageProcessor
    participant UI as React
  end
  box rgb(232,244,232) MCP server
    participant X as POST /mcp
    participant TL as tool handler
    participant FS as FormService and ProfileSurface
  end

  Note over D,X: Page load
  D->>C: connect(StreamableHTTPClientTransport /mcp)
  C->>X: initialize

  Note over U,FS: OPEN
  U->>D: clicks Open (custom or basic, optional theme)
  rect rgb(255,235,235)
    Note over D: The button stands in for the model, and the tool is called BEFORE the app loads
    D->>C: callTool(open_customer_profile)
    C->>X: tools/call
    X->>TL: handler, then surface.open()
    TL-->>C: CallToolResult (resource block still intact)
    D->>C: listTools(), reads _meta.ui.resourceUri
    D->>C: readResource(uri) on EVERY open, with no cache
    C->>X: resources/read
    X-->>D: HTML
  end
  D->>GW: new iframe, srcdoc = HTML
  D->>B: new AppBridge(client, hostInfo, capabilities, hostContext)
  B->>GW: connect(PostMessageTransport)
  GW->>B: ui/initialize
  B-->>GW: hostContext (theme, styles)
  rect rgb(255,235,235)
    B->>D: oninitialized
    D->>B: sendToolResult(raw result), with no tool-input notification first
  end
  B->>GW: ui/notifications/tool-result (content resource and structuredContent both intact)
  GW->>GW: toOutcome(), extractA2uiMessages() still prefers structuredContent.a2ui
  GW->>RT: runtime.apply()
  RT-->>UI: card

  Note over U,FS: EDIT, BLUR and SAVE (same app objects as in Claude)
  U->>UI: Edit, blur, Save
  UI->>RT: action or runtime.callTool or useRemoteCheck
  RT->>GW: gateway.call(tool, args)
  GW->>B: tools/call over postMessage
  rect rgb(255,235,235)
    B->>D: oncalltool(params), logged in the panel
    D->>C: client.callTool(params)
    C->>X: tools/call, directly with no tunnel
  end
  X->>TL: handler
  TL->>FS: load and edit, or check, or submit
  FS-->>TL: result
  TL-->>C: CallToolResult
  C-->>D: result, logged in the panel
  D-->>B: return result
  B-->>GW: response
  GW-->>RT: ToolOutcome, processMessages()
  rect rgb(255,235,235)
    RT->>GW: notifyModel(summary) after a save
    GW->>B: ui/update-model-context
    B->>D: onupdatemodelcontext, logged only, with no model to receive it
  end
```

---

## 3. Mock gateway (`pnpm dev`, or `?mock=1`)

There's no host and no server. `main.tsx` sees it isn't running in an iframe and builds a `MockServerGateway` instead. The A2UI payloads are fixtures recorded from the real server with `pnpm fixtures`, and the Tier 2 and Tier 3 outcomes are fakes.

```mermaid
sequenceDiagram
  autonumber
  actor U as You
  box rgb(228,238,246) Browser tab (no iframe)
    participant MAIN as main.tsx
    participant MG as MockServerGateway
    participant RT as A2uiRuntime and MessageProcessor
    participant UI as React and DevToolbar
  end

  Note over U,UI: OPEN
  U->>MAIN: open http://localhost:5173/?mock=1&catalog=custom
  MAIN->>MAIN: createGateway(), not in an iframe
  MAIN->>MG: new MockServerGateway(catalog, theme)
  rect rgb(255,235,235)
    MG->>MG: load the open-custom.json fixture and emit it as if the host pushed the tool result
  end
  MAIN->>RT: createA2uiRuntime(gateway, catalogs)
  MAIN->>UI: render App
  UI->>MG: onToolResult(listener), which drains the buffered fixture
  UI->>RT: runtime.apply(), then card

  Note over U,UI: EDIT, BLUR and SAVE
  U->>UI: Edit, blur, Save
  UI->>RT: action or runtime.callTool or useRemoteCheck
  RT->>MG: gateway.call(tool, args)
  rect rgb(255,235,235)
    MG->>MG: delay(250 ms)
    MG->>MG: handle(tool, args)
    Note right of MG: switch_profile_view: the edit fixture, patched with current values<br/>check tools: hard-coded fakes<br/>update: JsonSchemaValidator plus fake rules, then the card
  end
  MG-->>RT: ToolOutcome
  RT->>RT: processMessages()
  rect rgb(255,235,235)
    RT->>MG: notifyModel(summary)
    MG->>MG: lastModelNote = summary
    U->>UI: DevToolbar, Last model note
  end
```

---

## 4. A second surface in the same app instance (Recent orders)

This works the same in Claude and the dev host, because it is driven by app-only tool calls from inside the iframe. The `MessageProcessor` sends each message to the surface its `surfaceId` names, so the two surfaces never affect each other.

```mermaid
sequenceDiagram
  autonumber
  actor U as User
  box rgb(228,238,246) App iframe (one app instance)
    participant UI as SurfaceHost
    participant MP as MessageProcessor
    participant GW as McpServerGateway
  end
  participant H as Host (Claude or dev host)
  box rgb(232,244,232) MCP server
    participant OT as ordersTools
    participant OS as OrdersSurface
    participant OR as OrderRepository
  end

  Note over UI,MP: customer-profile is already showing (created by open_customer_profile)
  U->>UI: clicks Recent orders on the card
  UI->>MP: action event, name show_recent_orders
  MP->>GW: runtime.callTool(show_recent_orders, customerId)
  GW->>H: tools/call over postMessage
  H->>OT: tools/call show_recent_orders
  OT->>OR: recentForCustomer(customerId, 5)
  OT->>OS: open(customerId, orders)
  OS-->>OT: deleteSurface, createSurface (basic catalog), updateComponents, updateDataModel
  OT-->>GW: result, every message has surfaceId order-history
  GW->>MP: processMessages()
  rect rgb(255,248,225)
    MP->>MP: deleteSurface order-history does nothing (not open yet)
    MP->>MP: createSurface order-history, a separate catalog and data model
  end
  MP-->>UI: onSurfaceCreated, which renders a second A2uiSurface below the profile

  Note over U,OR: Edit and Save on the profile send messages to customer-profile only, so order-history is untouched

  U->>UI: clicks Close on the orders surface
  UI->>MP: action event, name hide_recent_orders
  MP->>GW: runtime.callTool(hide_recent_orders)
  GW->>H: tools/call over postMessage
  H->>OT: tools/call hide_recent_orders
  OT->>OS: close()
  OT-->>GW: deleteSurface order-history
  GW->>MP: processMessages()
  MP-->>UI: onSurfaceDeleted, and only the profile remains
```

---

## What the comparison shows

- **The app doesn't change between setups. Only the `ServerGateway` adapter does.** Everything from `A2uiRuntime` down (MessageProcessor, catalog, `ValidatedForm`, `useRemoteCheck`) is the same code in all three diagrams. That's the point of the gateway port.
- **The dev host is close to Claude, but not the same.** It uses the real wire protocol and the real server, but it skips the three behaviours that broke the first Claude run. It re-reads the HTML every time, so there's no cache. It doesn't flatten resource blocks into text. It doesn't send `tool-input`. A bug that only happens in Claude can pass in the dev host, which is why the payload also goes in `structuredContent.a2ui` and why the resource URI is content-hashed.
- **The mock gateway tests the UI, not the system.** The rendering is exact because the fixtures come from the server, but the validation outcomes are hand-written. If you change a server rule, re-record the fixtures and update `handle()`, or the mock will drift from the server.
- **Every app-only tool call in Claude is a full round trip:** iframe, host, Claude's backend, tunnel, then a new `McpServer` on our side. That's why remote checks are cached and drop stale responses in `useRemoteCheck`, and why submits carry an idempotency key.
