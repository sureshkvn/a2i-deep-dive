# a2i-deep-dive: MCP App + A2UI Customer Profile spike

An MCP server and an MCP App that render a **Customer Profile card** and an **edit form** as A2UI v1.0 surfaces inside Claude. The form validates in three tiers (declarative, remote, server-only), and the brand theme (holiday, summer, default) can be chosen by the server or by the user.

The architecture document is the companion to this repo. This README covers running the code, how it maps to the doc, and where it differs from the doc.

## Quick start

```bash
pnpm install
pnpm build            # builds the single-file app bundle (+ the local test host)
pnpm dev:server       # MCP server on http://localhost:8787/mcp
```

Ways to try it:

| Where | How | What it exercises |
|---|---|---|
| Browser, no server | `pnpm dev:app`, then open http://localhost:5173/?mock=1 (add `&catalog=basic`) | UI, themes and tier 1, using `MockServerGateway` |
| Local MCP Apps host | open http://localhost:8787/dev-host | The real path: app in a sandboxed iframe, `postMessage` to the host, `tools/call` to the server |
| Claude | `pnpm tunnel` (cloudflared), then add `https://<random>.trycloudflare.com/mcp` as a custom connector | The demo |
| Command line | `pnpm smoke` (with the server running) | Every tool and every validation tier, through a real MCP client |

Other commands: `pnpm typecheck`, `pnpm test`, and `pnpm fixtures` (re-records the server's A2UI payloads for the mock; run it after changing the form or the views).

The caller identity is simulated with `SPIKE_CALLER_ID` (default `C-1001`). Opening `C-1002` and saving shows the server-only rule "you can only edit your own profile".

## Layout

Diagrams: [ER model](docs/er-model.md) (MCP Apps and A2UI terms with their cardinalities), [object models](docs/object-models.md) (contracts, server, app) and [sequence diagrams](docs/sequence-diagrams.md) (Claude vs. the dev host vs. the mock gateway).

```text
packages/
├── contracts/   shared types: A2UI message subset, FieldErrors, tool names, ValidatedFormSpec, themes, orders
├── server/
│   ├── src/forms/            defineForm, customerProfile.form (single source of truth), FormService
│   ├── src/validation/       server-rule runner, zod → FieldErrors, phone + ZIP helpers
│   ├── src/a2ui/             message builders, card view, ProfileSurface, OrdersSurface, strategies/ (custom | basic)
│   ├── src/mcp/              entry tool, form tools (view switch, checks, submit, theme), orders tools, ui:// resource
│   ├── src/domain|infra/     Customer and Order repository ports + in-memory adapters (data/*.json)
│   ├── src/theme/            themePolicy (argument > saved preference > season > default)
│   ├── src/composition.ts    composition root
│   └── scripts/              smoke.ts (MCP client E2E), writeFixtures.ts
└── app/
    ├── src/gateway/          ServerGateway port, McpServerGateway (ext-apps App), MockServerGateway
    ├── src/context/          GatewayContext/RuntimeContext (DI), BrandThemeContext
    ├── src/a2ui/             runtime (MessageProcessor ↔ gateway), SurfaceHost, catalog/
    │   └── catalog/          basic/ (our React impls of basic components), ValidatedForm/ (RHF), profileCatalog
    ├── src/validation/       JSON Schema validator (@cfworker/json-schema, CSP-safe)
    ├── src/theme/            tokens.css (layer 1), brands.css (layer 2), app.css, ThemeToggle
    ├── src/dev/              fixtures recorded from the server, DevToolbar (mock only)
    └── dev-host/             minimal MCP Apps host for local testing (served at /dev-host)
```

## Where each concept lives

**Server patterns**

| Pattern | File |
|---|---|
| Single source of truth | `server/src/forms/customerProfile.form.ts`: zod schema + `.meta({ ui })` + remote checks + server rules |
| Form as a service | `server/src/forms/FormService.ts`: `jsonSchema()`, `fieldSpecs()`, `check()`, `validate()`, `submit()` (idempotent) |
| Adapter / Strategy | `server/src/a2ui/strategies/`: `ValidatedFormStrategy` (custom catalog), `BasicCatalogStrategy` (stock components + `@checks`) |
| Builder | `server/src/a2ui/messages.ts` |
| Ordered rule chain | `server/src/validation/serverRules.ts` (stops at a form-level error) |
| Registry | Remote checks become app-only tools automatically in `server/src/mcp/formTools.ts` |
| Repository | `server/src/domain/CustomerRepository.ts` + `server/src/infra/InMemoryCustomerRepository.ts` |

**Client patterns**

| Pattern | File |
|---|---|
| Ports and adapters | `app/src/gateway/ServerGateway.ts`, `McpServerGateway.ts`, `MockServerGateway.ts` |
| Composition root | `app/src/main.tsx` (picks MCP or mock; registers `ontoolresult` before `connect()`) |
| DI with context | `app/src/context/GatewayContext.tsx` (`useGateway`, `useRuntime`) |
| RHF inside a catalog component | `app/src/a2ui/catalog/ValidatedForm/` (resolver = server JSON Schema; remote checks on blur) |
| Data binding | Card Text components bound to `/customer/*` and `/view/*`; a save sends only `updateDataModel` |
| Design tokens | `app/src/theme/tokens.css` → `brands.css` (holiday/summer × light/dark) |
| Test double | `MockServerGateway` + `app/test/fixtures.test.ts` (server payloads validated by web_core v1.0) |
| Several surfaces in one app instance | `SurfaceHost` renders every surface the `MessageProcessor` holds; `app/test/twoSurfaces.test.ts` |

**A second surface in the same app instance** (Recent orders)

The card's **Recent orders** button calls the app-only tool `show_recent_orders`. Its result opens a second surface, `order-history`, below the profile in the **same iframe**. A model call to a UI tool would open a new iframe, so a second surface in the same app instance has to come from a call the app makes, or from the entry tool's own result. The orders surface uses the basic catalog, whichever catalog the profile uses. It has its own data model, and its **Close** button (`hide_recent_orders`) sends only `deleteSurface order-history`. Editing and saving the profile never touches it.

- The server is stateless, so it can't know whether the surface is already open. `createSurface` on an existing id is an error, while `deleteSurface` on a missing id does nothing. `OrdersSurface.open()` therefore sends delete-then-create, which also works as a refresh.
- The app needed **no code changes**: `SurfaceHost` already renders every surface, and button events are sent to tools by name. A new surface is a server-only change, as long as it uses components the bundle already has.
- Files: `server/src/a2ui/ordersSurface.ts`, `server/src/mcp/ordersTools.ts`, `server/src/domain/OrderRepository.ts`, `server/data/orders.json`.

**Validation tiers** (Customer Profile)

| Tier | Where it runs | What travels to the client |
|---|---|---|
| Declarative | Client (`@cfworker/json-schema`, or `@checks` in the basic variant) and server (zod) | JSON Schema generated from the zod schema |
| Remote | Server, called on blur through `check_email_available`, `check_phone`, `check_postal_code`, and again on submit | Only the tool name and argument mapping |
| Server-only | Server, on submit: caller owns the profile, record not stale, disposable-domain blocklist, at most 2 email changes per day | Nothing; only resulting `fieldErrors` |

All tiers report through one contract: `{ ok: false, fieldErrors: { "/email": "...", "_form": "..." } }`.

**Themes:** light/dark comes from the host (`hostContext`). The brand comes from the user's toggle, then the server hint, then default. The server hint arrives in `structuredContent.brandTheme` and follows `themePolicy`: a chat argument, then the saved preference, then the season. The toggle saves the user's choice through `set_theme_preference`.

## Differences from the architecture doc, and what the spike found

1. **`@a2ui/web_core` has no 1.0 release.** The latest version is 0.18.0, which implements protocol v1.0 under the `@a2ui/web_core/v1_0` subpath. That's what the spike uses.
2. **React rendering.** No React catalog exists for v1.0. The "thin surface host" uses the version-agnostic `A2uiSurface` and `createComponentImplementation` from `@a2ui/react` 0.17.1. On top of that are our own React implementations of the basic components plus `ValidatedForm`. Because those implementations use the `--cp-*` tokens, brand themes apply to the basic variant too.
3. **Component ids must be UAX #31 identifiers.** `card-body` is rejected; the spike uses `card_body`. `app/test/fixtures.test.ts` now catches this class of error.
4. **Basic `Text` has only the `body` and `caption` variants.** The card title is `formatString("## ${/customer/fullName}")`, rendered as simple Markdown.
5. **No `<form>` elements in the app.** MCP App iframes are sandboxed without `allow-forms`, so the browser never fires `submit`. Found with `/dev-host`; this also corrects what I said earlier in our chat. Save is a button that calls RHF's `handleSubmit`.
6. **Submit tool `inputSchema`:** `values` is a loose record, not the form's zod `.shape`. A strict schema would turn tier-1 failures into MCP protocol errors, not field errors the form can show. `FormService` validates instead.
7. **Phone:** the declarative pattern is lenient (`^[+]?[0-9 ()-]{8,20}$`). Strict E.164 normalization is the remote tier, which keeps a phone library out of the bundle. The doc's table had the strict pattern on the client.
8. **The basic `ChoicePicker` binds to a string list.** The basic variant stores the state as `["NJ"]`, and the submit tool unwraps it.
9. **MCP SDK v2:** `@modelcontextprotocol/ext-apps` 2.x requires the split v2 packages (`@modelcontextprotocol/server`, `/node`, `/express`, `/client`). The app imports `ext-apps/app-with-deps`, which keeps the server SDK's zod v4 out of the browser bundle. The app uses zod 3 because web_core's catalog API is built on it.
10. **Stateless Streamable HTTP:** the server creates an `McpServer` per request; the repository is shared. `GET /mcp` returns 405.
11. **Bundle size:** about 1.4 MB, or about 370 KB gzipped. This includes Lit (pulled in by web_core), zod and the MCP SDK. It's fine for a spike; worth trimming before production. Inside Claude the card takes a second or two to appear while the bundle loads.

### Found running inside Claude

12. **Claude turns embedded resources into text.** The entry tool's `application/a2ui+json` resource block reached the app as a plain `text` block, so the app found no A2UI and showed "Waiting for the profile…". `structuredContent` arrives intact, so every tool result now also carries the messages in `structuredContent.a2ui`, and `extractA2uiMessages` reads that first. The resource block stays for clients that read A2UI from `content`. Consequence: the A2UI JSON travels in `structuredContent`, which a host may also show to the model.
13. **Claude caches the app by its `ui://` URI.** After a rebuild, Claude kept rendering the original bundle and never sent `resources/read` again. The app is now published under a content-hashed URI (`ui://customer-profile/app/<sha256:12>`), and the entry tool's `_meta.ui.resourceUri` points to it, so each build has its own URI. Claude picked up the new URI one chat later, after it refreshed `tools/list`. The dev host reads the URI from the tool metadata, as Claude does.
14. **What Claude reports as a host:** name `Claude` 1.0.0, with the capabilities `openLinks`, `downloadFile`, `serverTools`, `serverResources`, `logging`, `sandbox`, `updateModelContext` and `message`. Its host context includes `toolInfo`, `theme`, `styles`, `displayMode`, `containerDimensions`, `locale` and `timeZone`. It sends `ontoolinput` before `ontoolresult`. Server calls come from Claude's backend (user agent `Claude-User`), not from the browser.

## Not covered

- Verified inside Claude (desktop, via the quick tunnel): open, Edit, save, and the theme toggle. Not yet tried there: the field and form errors, dark mode, the basic catalog, and whether `ui/update-model-context` reaches later chat turns.
- No OAuth (identity is simulated), no persistence (data resets on restart), and the quick-tunnel URL changes on every run.
