# Object models

There is one diagram per package. Each shows the types and classes in that package and how they relate. Names match the source, so you can search for them. Arrows pointing at `contracts` types mean "uses the shared type". There are three packages:

- [`contracts`](#contracts): types and helpers that both sides import.
- [`server`](#server): the MCP server, which also builds the A2UI messages.
- [`app`](#app): the MCP App that runs inside the host, plus the local dev host.

Legend: `<<interface>>` marks a port or contract, `..|>` means "implements", `*--` means "owns", `-->` means "holds a reference to" and `..>` means "uses or creates".

## contracts

`packages/contracts/src`. This package holds data shapes only and has no runtime dependencies. The server and the app both import it, which keeps both sides of the wire in step.

```mermaid
classDiagram
  direction LR

  namespace customer_ts {
    class Customer {
      +id string
      +fullName string
      +email string
      +phone string
      +address Address
      +version number
      +themePreference BrandTheme
    }
    class Address {
      +line1 string
      +line2 string
      +city string
      +state string
      +postalCode string
    }
    class CustomerProfileValues {
      <<type>>
      Pick of fullName, email, phone, address
    }
  }

  namespace theme_ts {
    class BrandTheme {
      <<enum>>
      default
      holiday
      summer
    }
  }

  namespace a2ui_ts {
    class A2uiMessage {
      <<union>>
      +version 1.0
    }
    class CreateSurfaceMessage {
      +surfaceId string
      +catalogId string
      +components A2uiComponent[]
      +dataModel object
    }
    class UpdateComponentsMessage {
      +surfaceId string
      +components A2uiComponent[]
    }
    class UpdateDataModelMessage {
      +surfaceId string
      +path string
      +value unknown
    }
    class DeleteSurfaceMessage {
      +surfaceId string
    }
    class A2uiComponent {
      +id string
      +component string
      +props ...
    }
    class A2uiPath {
      +at_path JSON Pointer
    }
    class A2uiCall {
      +at_call string
      +args object
    }
    class A2uiCheckRule {
      +condition A2uiPath or A2uiCall
      +message string
    }
    class a2ui_helpers {
      <<module>>
      +A2UI_MIME_TYPE
      +BASIC_CATALOG_ID
      +PROFILE_CATALOG_ID
      +PROFILE_SURFACE_ID
      +extractA2uiMessages(result) A2uiMessage[]
    }
  }

  namespace form_spec_ts {
    class ValidatedFormSpec {
      +formId string
      +version number
      +title string
      +customerId string
      +surfaceId string
      +jsonSchema JsonSchemaObject
      +fields FieldUiSpec[]
      +submitTool string
      +cancel tool and args
    }
    class FieldUiSpec {
      +name string
      +label string
      +widget FieldWidget
      +group string
      +placeholder string
      +options label and value[]
      +remoteCheck RemoteCheckRef
      +messages map
    }
    class RemoteCheckRef {
      +tool string
      +args map of arg to field or =literal
    }
    class FieldWidget {
      <<enum>>
      text
      email
      tel
      select
    }
  }

  namespace errors_ts {
    class SubmitResult {
      <<union>>
    }
    class SubmitSuccess {
      +ok true
      +value T
    }
    class SubmitFailure {
      +ok false
      +fieldErrors FieldErrors
    }
    class FieldErrors {
      <<type>>
      JSON Pointer or _form to message
    }
    class CheckResult {
      +valid boolean
      +message string
      +normalized string
    }
    class pointer_helpers {
      <<module>>
      +FORM_ERROR_KEY = _form
      +pointerToFieldName(pointer) string
      +fieldNameToPointer(name) string
    }
  }

  namespace tools_ts {
    class TOOLS {
      <<const>>
      openProfile = open_customer_profile
      switchView = switch_profile_view
      checkEmail = check_email_available
      checkPhone = check_phone
      checkPostalCode = check_postal_code
      updateProfile = update_customer_profile
      setTheme = set_theme_preference
    }
    class CatalogVariant {
      <<enum>>
      custom
      basic
    }
    class OpenProfileOutput {
      +customerId string
      +catalog CatalogVariant
      +brandTheme BrandTheme
      +brandThemeSource string
    }
    class UpdateProfileOutput {
      <<union>>
      ok true, customer, summary
      ok false, fieldErrors
    }
  }

  namespace orders_ts {
    class Order {
      +id string
      +customerId string
      +placedOn ISO date
      +itemCount number
      +totalCents number
      +currency USD
      +status OrderStatus
    }
    class ORDERS_SURFACE_ID {
      <<const>>
      order-history
    }
  }

  Customer *-- Address
  Customer --> BrandTheme
  CustomerProfileValues ..> Customer : subset of

  A2uiMessage <|-- CreateSurfaceMessage
  A2uiMessage <|-- UpdateComponentsMessage
  A2uiMessage <|-- UpdateDataModelMessage
  A2uiMessage <|-- DeleteSurfaceMessage
  CreateSurfaceMessage o-- A2uiComponent
  UpdateComponentsMessage o-- A2uiComponent
  A2uiComponent ..> A2uiPath : props bind to
  A2uiComponent ..> A2uiCall : props call
  A2uiCheckRule --> A2uiPath
  A2uiCheckRule --> A2uiCall
  a2ui_helpers ..> A2uiMessage : extracts

  ValidatedFormSpec *-- FieldUiSpec
  FieldUiSpec --> RemoteCheckRef
  FieldUiSpec --> FieldWidget
  ValidatedFormSpec ..> A2uiComponent : is the spec prop of ValidatedForm

  SubmitResult <|-- SubmitSuccess
  SubmitResult <|-- SubmitFailure
  SubmitFailure --> FieldErrors
  RemoteCheckRef ..> TOOLS : tool is an app-only tool

  OpenProfileOutput --> CatalogVariant
  OpenProfileOutput --> BrandTheme
  UpdateProfileOutput --> Customer
  UpdateProfileOutput --> FieldErrors
  Order ..> Customer : customerId
```

## server

`packages/server/src`. The layers run from the outside in: HTTP, then the MCP registration functions, then the A2UI builders and the form service, then the domain ports. `composition.ts` is the only place that creates concrete classes.

```mermaid
classDiagram
  direction TB

  namespace http_and_mcp {
    class index_ts {
      <<entry>>
      +POST /mcp
      +GET /dev-host
      +GET /health
      new McpServer and transport per request
    }
    class createMcpServer {
      <<function>>
      +createMcpServer(deps) McpServer
    }
    class appResource_ts {
      <<function>>
      +registerProfileAppResource(server, deps) uri
    }
    class entryTool_ts {
      <<function>>
      +registerEntryTool(server, deps, appUri)
      tool open_customer_profile, visibility model
    }
    class formTools_ts {
      <<function>>
      +registerFormTools(server, deps)
      switch_profile_view, one tool per RemoteCheck,
      update_customer_profile, set_theme_preference,
      all visibility app
    }
    class ordersTools_ts {
      <<function>>
      +registerOrdersTools(server, deps)
      show_recent_orders, hide_recent_orders,
      visibility app
    }
    class deps_ts {
      <<module>>
      +APP_RESOURCE_URI
      +appResourceUri(html) ui://customer-profile/app/hash
      +toolResult(text, a2ui, structured, isError) CallToolResult
      +formContext(deps) FormContext
    }
    class ServerDeps {
      <<interface>>
      +customers CustomerRepository
      +emailChanges EmailChangeLog
      +form FormService
      +surface ProfileSurface
      +orders OrderRepository
      +ordersSurface OrdersSurface
      +callerId string
      +loadAppHtml() string
      +now() Date
    }
    class composition_ts {
      <<composition root>>
      +createDeps(overrides) ServerDeps
    }
  }

  namespace forms {
    class FormDefinition~S~ {
      <<interface>>
      +id string
      +title string
      +schema ZodObject
      +submitTool string
      +remoteChecks RemoteCheck[]
      +serverRules ServerRule[]
      +persist(values, meta, ctx) SubmitResult
      +load(customerId, ctx) values and version
    }
    class RemoteCheck~T~ {
      <<interface>>
      +name string = MCP tool name
      +description string
      +inputShape zod shape
      +field JSON Pointer
      +clientArgs map
      +argsFromValues(values, meta) args
      +run(args, ctx) CheckResult
    }
    class ServerRule~T~ {
      <<interface>>
      +name string
      +run(values, meta, ctx) FieldErrors or null
    }
    class FieldUiMeta {
      +label string
      +widget FieldWidget
      +group string
      +remoteCheck string
      +messages map
    }
    class FormContext {
      +callerId string
      +now Date
      +customers CustomerRepository
      +emailChanges EmailChangeLog
    }
    class SubmitMeta {
      +customerId string
      +version number
    }
    class FormService~S~ {
      +def FormDefinition
      -idempotency Map
      +jsonSchema() JsonSchemaObject
      +fieldsWithMeta() name, meta, required[]
      +fieldSpecs() FieldUiSpec[]
      +remoteCheck(name) RemoteCheck
      +check(name, args, ctx) CheckResult
      +validate(raw, meta, ctx) ValidationOutcome
      +submit(input, ctx) SubmitResult
    }
    class customerProfileForm {
      <<instance>>
      zod schema with ui meta
      3 remote checks: email, phone, postal code
      4 server rules: caller-owns-profile,
      record-not-stale, no-disposable-email,
      email-change-limit
    }
  }

  namespace a2ui {
    class ProfileSurface~S~ {
      -strategies custom and basic
      +surfaceId string
      +strategy(variant) EditViewStrategy
      +open(customer, variant) A2uiMessage[]
      +edit(customerId, version, values, variant) A2uiMessage[]
      +card(customer, variant) A2uiMessage[]
      +errors(fieldErrors) A2uiMessage[]
    }
    class EditViewStrategy {
      <<interface>>
      +variant CatalogVariant
      +catalogId string
      +errorsInDataModel boolean
      +components(input) A2uiComponent[]
      +formData(input) object
    }
    class ValidatedFormStrategy {
      catalogId = PROFILE_CATALOG_ID
      errorsInDataModel = false
      one ValidatedForm component with spec
    }
    class BasicCatalogStrategy {
      catalogId = BASIC_CATALOG_ID
      errorsInDataModel = true
      TextField, ChoicePicker, Button with checks
    }
    class messages_ts {
      <<module>>
      +a2ui.createSurface / updateComponents / updateDataModel
      +ui.text / column / row / card / button
      +path() call() fmt() check()
    }
    class profileCard_view {
      <<module>>
      +profileCardComponents() A2uiComponent[]
      +cardViewModel(customer, catalog)
    }
    class OrdersSurface {
      +surfaceId string = order-history
      +open(customerId, orders) delete, create, components, data
      +close() deleteSurface
    }
  }

  namespace domain_and_infra {
    class CustomerRepository {
      <<interface>>
      +get(id) Customer
      +findByEmail(email) Customer
      +update(id, values, expectedVersion) UpdateOutcome
      +setThemePreference(id, theme)
    }
    class EmailChangeLog {
      <<interface>>
      +record(customerId, at)
      +countSince(customerId, since) number
    }
    class InMemoryCustomerRepository {
      -byId Map
      +fromFile(path)$
    }
    class InMemoryEmailChangeLog {
      -events Map
    }
    class OrderRepository {
      <<interface>>
      +recentForCustomer(customerId, limit) Order[]
    }
    class InMemoryOrderRepository {
      +fromFile(path)$
    }
    class UpdateOutcome {
      <<union>>
      updated, customer
      not-found
      version-conflict, current
    }
  }

  namespace policy_and_validation {
    class themePolicy {
      <<module>>
      +decideTheme(requested, customer, now) ThemeDecision
      +seasonalTheme(now) BrandTheme
    }
    class validation {
      <<module>>
      +toFieldErrors(zodError) FieldErrors
      +mergeErrors(sets) FieldErrors
      +runServerRules(rules, values, meta, ctx)
      phone.ts, usStates.ts
    }
  }

  index_ts ..> createMcpServer : per request
  index_ts ..> composition_ts : once at startup
  composition_ts ..> ServerDeps : builds
  createMcpServer ..> appResource_ts
  createMcpServer ..> entryTool_ts
  createMcpServer ..> formTools_ts
  createMcpServer ..> ordersTools_ts
  ordersTools_ts --> ServerDeps
  ServerDeps --> OrderRepository
  ServerDeps --> OrdersSurface
  OrdersSurface ..> messages_ts
  InMemoryOrderRepository ..|> OrderRepository
  appResource_ts ..> deps_ts : appResourceUri
  entryTool_ts ..> deps_ts : toolResult
  formTools_ts ..> deps_ts : toolResult
  entryTool_ts ..> themePolicy
  entryTool_ts --> ServerDeps
  formTools_ts --> ServerDeps

  ServerDeps --> CustomerRepository
  ServerDeps --> EmailChangeLog
  ServerDeps --> FormService
  ServerDeps --> ProfileSurface

  FormService *-- FormDefinition
  FormDefinition *-- RemoteCheck
  FormDefinition *-- ServerRule
  FormDefinition ..> FieldUiMeta : zod .meta ui
  customerProfileForm ..|> FormDefinition
  RemoteCheck ..> FormContext
  ServerRule ..> FormContext
  ServerRule ..> SubmitMeta
  FormService ..> validation
  FormContext --> CustomerRepository
  FormContext --> EmailChangeLog

  ProfileSurface --> FormService
  ProfileSurface *-- EditViewStrategy
  ValidatedFormStrategy ..|> EditViewStrategy
  BasicCatalogStrategy ..|> EditViewStrategy
  ProfileSurface ..> messages_ts
  ProfileSurface ..> profileCard_view
  BasicCatalogStrategy ..> messages_ts

  InMemoryCustomerRepository ..|> CustomerRepository
  InMemoryEmailChangeLog ..|> EmailChangeLog
  CustomerRepository ..> UpdateOutcome
```

## app

`packages/app/src` holds the MCP App bundle, and `packages/app/dev-host` holds the local test host. The UI depends only on the `ServerGateway` port. `main.tsx` picks the adapter: `McpServerGateway` when the page runs inside a host iframe, `MockServerGateway` in a plain tab or with `?mock=1`.

```mermaid
classDiagram
  direction TB

  namespace composition {
    class main_tsx {
      <<composition root>>
      +createGateway() ServerGateway
      in iframe: McpServerGateway.connect()
      plain tab or mock=1: new MockServerGateway()
      createA2uiRuntime(gateway, catalogs)
    }
  }

  namespace gateway {
    class ServerGateway {
      <<interface>>
      +kind mcp or mock
      +call(tool, args) ToolOutcome
      +notifyModel(summary)
      +onToolResult(listener) unsubscribe
      +getHostContext() HostContextSnapshot
      +onHostContextChanged(listener) unsubscribe
    }
    class McpServerGateway {
      -app App ext-apps
      -results BufferedEmitter
      -hostContext HostContextSnapshot
      +connect()$ McpServerGateway
    }
    class MockServerGateway {
      -customer Customer
      -validator JsonSchemaValidator
      +lastModelNote string
      +setColorScheme(scheme)
      -handle(tool, args) ToolOutcome
      -submit(args, catalog)
      fixtures recorded from the real server
    }
    class ToolOutcome~T~ {
      +messages A2uiMessage[]
      +data T = structuredContent
      +text string
      +isError boolean
    }
    class HostContextSnapshot {
      +theme light or dark
      +styles variables, css fonts
    }
    class BufferedEmitter~T~ {
      -listeners Set
      -buffer T[]
      +emit(value)
      +subscribe(listener) unsubscribe
    }
    class toOutcome {
      <<function>>
      +toOutcome(callToolResult) ToolOutcome
      uses contracts extractA2uiMessages
    }
  }

  namespace a2ui_runtime {
    class A2uiRuntime {
      <<interface>>
      +processor MessageProcessor
      +apply(outcome)
      +callTool(tool, args) ToolOutcome
      onAction maps event.name to a tool call
    }
    class MessageProcessor {
      <<a2ui web_core>>
      +model surfacesMap
      +processMessages(messages)
    }
    class Catalog {
      <<a2ui web_core>>
      profileCatalog = PROFILE_CATALOG_ID
      basicReactCatalog = BASIC_CATALOG_ID
    }
    class SurfaceHost {
      <<component>>
      renders A2uiSurface per surface
      or Waiting for the profile
    }
  }

  namespace catalog_components {
    class BasicComponents {
      <<components>>
      Text, Column, Row, Card, Divider,
      Button, TextField, ChoicePicker
    }
    class ValidatedForm {
      <<custom component>>
      props spec ValidatedFormSpec, values
      useForm with jsonSchemaResolver
      onBlurField, onSubmit, cancel
    }
    class useRemoteCheck {
      <<hook>>
      -cache per args
      -sequence per field, drops stale
      +run(field, getValue, context) error or null
    }
    class jsonSchemaResolver {
      <<function>>
      +jsonSchemaResolver(validator) RHF Resolver
    }
    class JsonSchemaValidator {
      -validator cfworker Validator
      -messages per pointer
      +validate(values) FieldErrors
    }
  }

  namespace react_shell {
    class App_tsx {
      <<component>>
      subscribes gateway.onToolResult
      runtime.apply, setServerHint
    }
    class GatewayContext {
      <<context>>
      +useGateway()
      +useRuntime()
    }
    class BrandThemeProvider {
      <<context>>
      +brand, source, scheme
      +setBrand(brand) calls set_theme_preference
      applies host style variables
    }
    class ThemeToggle {
      <<component>>
    }
    class DevToolbar {
      <<component>>
      mock gateway only
    }
  }

  namespace dev_host {
    class devHost_ts {
      <<page>>
      +open(catalog, theme)
      +log(label, detail)
      stands in for the model and the host
    }
    class Client {
      <<mcp client>>
      StreamableHTTPClientTransport to /mcp
    }
    class AppBridge {
      <<ext-apps host side>>
      +sendToolResult(result)
      +setHostContext(ctx)
      oncalltool, onupdatemodelcontext,
      oninitialized, onsizechange
    }
  }

  McpServerGateway ..|> ServerGateway
  MockServerGateway ..|> ServerGateway
  McpServerGateway *-- BufferedEmitter
  MockServerGateway *-- BufferedEmitter
  MockServerGateway *-- JsonSchemaValidator
  McpServerGateway ..> toOutcome
  ServerGateway ..> ToolOutcome
  ServerGateway ..> HostContextSnapshot

  main_tsx ..> McpServerGateway : creates
  main_tsx ..> MockServerGateway : creates
  main_tsx ..> A2uiRuntime : createA2uiRuntime
  main_tsx ..> App_tsx : renders

  A2uiRuntime --> ServerGateway
  A2uiRuntime *-- MessageProcessor
  MessageProcessor --> Catalog
  Catalog o-- BasicComponents
  Catalog o-- ValidatedForm
  SurfaceHost --> MessageProcessor

  App_tsx --> ServerGateway
  App_tsx --> A2uiRuntime
  App_tsx ..> GatewayContext : provides
  App_tsx ..> BrandThemeProvider
  App_tsx ..> SurfaceHost
  App_tsx ..> ThemeToggle
  App_tsx ..> DevToolbar
  ThemeToggle ..> BrandThemeProvider
  BrandThemeProvider ..> ServerGateway : via context

  ValidatedForm ..> GatewayContext : useGateway, useRuntime
  ValidatedForm ..> useRemoteCheck
  ValidatedForm ..> jsonSchemaResolver
  ValidatedForm ..> JsonSchemaValidator
  jsonSchemaResolver ..> JsonSchemaValidator
  useRemoteCheck ..> ServerGateway : call check tool

  devHost_ts *-- Client
  devHost_ts *-- AppBridge
  AppBridge --> Client : forwards app tool calls
  AppBridge ..> McpServerGateway : postMessage to iframe
```
