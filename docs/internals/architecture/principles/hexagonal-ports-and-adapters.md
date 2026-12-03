# Hexagonal ports and adapters

The application talks to the outside world only through ports it defines, and an adapter per
technology translates each port. Localix uses this to swap model providers, hosts and storage
without changing the feature that uses it, and to test the core with in-memory adapters.

## Source

Alistair Cockburn, "Hexagonal architecture" (also "Ports and Adapters"), first published 2005.
<https://alistair.cockburn.us/hexagonal-architecture/>

## What the source says

Cockburn states the intent as allowing an application to be driven equally by users, programs,
automated tests or batch scripts, and "to be developed and tested in isolation from its eventual
run-time devices and databases".

A port is a purposeful conversation the application holds with the outside, defined as an API. An
adapter converts between that API and one technology: a GUI, a test harness, a SQL database or an
in-memory mock. One port can have many adapters.

Primary, or driving, actors start the conversation; their ports are the application's offered API.
Secondary, or driven, actors are called by the application, for example a repository or a
notification service; their ports are interfaces the application requires. The distinction is who
initiates, not what technology is involved.

Tests drive the application through primary ports while mocks fill secondary ports, so regression
suites run without a UI or a live database. The hexagon is a drawing convention; Cockburn suggests a
small number of ports rather than one per use case.

## Rules we take

- Name every secondary dependency of a feature as an interface in that feature, never as a concrete
  import: a process it runs (`RunClaude`), a daemon it asks (the `localixd` bridge).
- Keep one adapter per technology behind each port; select it in the composition root.
- Provide an in-memory or scripted adapter for each secondary port the tests rely on.
- Keep primary adapters (Hono routes, the WebSocket RPC, mini app entry points) free of domain
  rules; they translate and delegate.

## How Localix applies it today

Primary ports: the API exposes typed Hono routes consumed by `apps/ui/src/shared/api/client.ts`;
`scripts/api-contract-guard.test.ts` keeps the UI on that typed client. Mini apps drive the host
through contracts in `packages/mini-app-sdk/src/manifest/index.ts`.

Secondary ports: `RunClaude` in `apps/api/src/features/claude-plugins/cli.ts` is the one way the
Store drives the `claude plugin` command; `createRunClaude` is the adapter, and the feature's tests
pass a scripted one. The chat host reaches the person's agent through `localixd`
(`apps/api/src/features/localixd/bridge.ts` carries what only Studio's window does), so Studio holds
no model client and no provider SDK (A3).

UI platform ports: `apps/ui/src/shared/lib/platformCapabilities.ts` wraps clipboard, external links
and reload. `scripts/check-architecture.mjs` reports "direct clipboard access bypasses
platformCapabilities" and "direct openExternal import bypasses platformCapabilities".

## Known gaps

- Storage is mostly not a port: feature repositories import `kysely` directly, so a feature service
  is usually tested against a real SQLite database rather than an in-memory adapter.
- No check proves that a port has a test adapter.
- Related: [Clean Architecture](clean-architecture.md), [agnostic core](agnostic-core.md),
  [code map](../../code-map.md).
