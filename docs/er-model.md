# ER model: MCP Apps + A2UI terms

This diagram shows how the terms relate, from the MCP server down to the React components, with the cardinality of each relationship. Two layers that are easy to forget sit in the middle: the **UI resource**, which is the HTML bundle, and the **app instance**, which is one iframe running that bundle. Tools never own surfaces. They reach them through the A2UI messages in their results.

```mermaid
erDiagram
  MCP_SERVER ||--|{ TOOL : registers
  MCP_SERVER ||--o{ UI_RESOURCE : serves
  TOOL }o--o| UI_RESOURCE : "links via _meta.ui.resourceUri"
  TOOL ||--o{ TOOL_CALL : "is invoked as"
  UI_RESOURCE ||--o{ APP_INSTANCE : "is loaded into"
  UI_RESOURCE ||--|{ CATALOG : ships
  TOOL_CALL ||--o| APP_INSTANCE : "opens (UI tool, model call)"
  APP_INSTANCE ||--o{ TOOL_CALL : "makes (app-only tools)"
  TOOL_CALL ||--o{ A2UI_MESSAGE : "result carries"
  APP_INSTANCE ||--o{ SURFACE : holds
  A2UI_MESSAGE }o--|| SURFACE : "targets by surfaceId"
  SURFACE }o--|| CATALOG : "bound at createSurface"
  SURFACE ||--|| DATA_MODEL : owns
  SURFACE ||--|{ COMPONENT_INSTANCE : contains
  CATALOG ||--|{ CATALOG_ENTRY : lists
  REACT_IMPLEMENTATION ||--|{ CATALOG_ENTRY : "is registered as"
  COMPONENT_INSTANCE }o--|| CATALOG_ENTRY : "is of type"
  COMPONENT_INSTANCE }o--o| DATA_MODEL : "binds to paths in"

  MCP_SERVER {
    string name "a2i-customer-profile"
    string endpoint "POST /mcp, stateless"
  }
  TOOL {
    string name PK "open_customer_profile, check_email_available, ..."
    string visibility "model or app"
    json inputSchema
  }
  UI_RESOURCE {
    string uri PK "ui://customer-profile/app/hash"
    string mimeType "text/html;profile=mcp-app"
    string text "single-file bundle, about 1.35 MB"
    json csp "no external domains"
  }
  TOOL_CALL {
    string tool FK
    json arguments
    json content "text for the model"
    json structuredContent "data and a2ui for the app"
  }
  APP_INSTANCE {
    string iframe "sandboxed, one per UI tool call"
    string gateway "McpServerGateway"
    object processor "A2UI MessageProcessor"
  }
  A2UI_MESSAGE {
    string version "1.0"
    string kind "createSurface, updateComponents, updateDataModel, deleteSurface"
    string surfaceId FK
  }
  SURFACE {
    string surfaceId PK "customer-profile"
    string catalogId FK "fixed for its lifetime"
  }
  DATA_MODEL {
    json customer "/customer"
    json view "/view"
    json form "/form"
  }
  CATALOG {
    string catalogId PK "PROFILE_CATALOG_ID or BASIC_CATALOG_ID"
    json functions "required, email, regex, formatString, ..."
  }
  CATALOG_ENTRY {
    string catalogId FK
    string componentType "Text, Button, ValidatedForm, ..."
  }
  REACT_IMPLEMENTATION {
    string name PK "Text, Column, ..., ValidatedForm"
    string source "src/a2ui/catalog"
  }
  COMPONENT_INSTANCE {
    string id PK "root, card, card_edit, edit, ..."
    string component FK "type name in the surface catalog"
    json props "may hold @path bindings"
  }
```

## How to read it

Mermaid's crow's-foot notation: `||` means exactly one, `o|` means zero or one, `|{` means one or more, and `o{` means zero or more.

| Relationship | Cardinality | Notes |
|---|---|---|
| Server → Tool | 1 to 1..* | A server registers its tools |
| Server → UI resource | 1 to 0..* | A server may serve several bundles |
| Tool → UI resource | 0..* to 0..1 | Each tool links to at most one bundle, and many tools can share one. App-only tools usually link to none. |
| Tool → Tool call | 1 to 0..* | Each invocation is a separate call |
| Tool call → App instance | 1 to 0..1 | A model call to a UI tool opens one iframe. Other calls open none. |
| App instance → Tool call | 1 to 0..* | The app calls app-only tools through the host |
| UI resource → App instance | 1 to 0..* | One bundle, many running copies |
| Tool call → A2UI message | 1 to 0..* | Check tools and `set_theme_preference` carry none |
| A2UI message → Surface | 0..* to 1 | Every message names one `surfaceId`. Together with the previous row, this makes **tools to surfaces many-to-many**. |
| App instance → Surface | 1 to 0..* | One `MessageProcessor` can hold several surfaces |
| Surface → Catalog | 0..* to 1 | One default catalog per surface, fixed by `createSurface`. Catalogs are shared. In A2UI v1.0 a single component can name another registered catalog with `@catalogId`. |
| Surface → Data model | 1 to 1 | Each surface has its own data model |
| Surface → Component instance | 1 to 1..* | The flat component list, linked by id |
| Component instance → Catalog entry | 0..* to 1 | Its type must exist in **its surface's** catalog |
| Catalog → Catalog entry | 1 to 1..* | The components the catalog allows |
| React implementation → Catalog entry | 1 to 1..* | One implementation can be listed in several catalogs. Catalog entries resolve the **catalogs to implementations many-to-many** relationship. |
| UI resource → Catalog | 1 to 1..* | The bundle ships, and registers, every catalog its surfaces may use |
| Component instance → Data model | 0..* to 0..1 | Props bound with `@path` read from the surface's data model |

## Counts in this spike

| Entity | Count | Detail |
|---|---|---|
| MCP server | 1 | Logically one. Physically a new `McpServer` per POST. |
| Tool | 9 | 1 visible to the model (`open_customer_profile`), 8 app-only: `switch_profile_view`, 3 checks, `update_customer_profile`, `set_theme_preference`, `show_recent_orders`, `hide_recent_orders` |
| UI resource | 1 | `ui://customer-profile/app/<hash>`, linked only by `open_customer_profile` |
| App instance | 1 per open | Each `open_customer_profile` call gets a new iframe |
| Surface | 1 or 2 per app instance | `customer-profile`, whose `root` slot holds either the card or the edit form. Plus `order-history` (basic catalog) while Recent orders is open. |
| Catalog | 2 shipped, 1 per surface | The profile uses custom (`PROFILE_CATALOG_ID`) or basic (`BASIC_CATALOG_ID`), chosen at open. `order-history` always uses basic, so one iframe can show both catalogs at once. |
| React implementation | 9 | 8 basic components in both catalogs, plus `ValidatedForm` in the custom catalog only |
| Catalog entry | 17 | 9 in the custom catalog plus 8 in the basic catalog |
