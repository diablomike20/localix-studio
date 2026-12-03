# Architecture

Localix runs a React workspace against a local Bun API, with a Tauri shell packaging both for
desktop use. Use this map to find the owner of a UI surface, runtime behavior, transport, or stored
record before changing it.

## Terminology

| Term                            | Meaning                                                                                                             | Boundary                                                    |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Agentic Development Environment | The product category covering connected development surfaces, context, your own agents, and extensible workbenches. | Do not use it to exclude non-code workbenches.              |
| Harness                         | Your own coding agent (Claude Code, Codex, any ACP agent), started and kept by `localixd`.                          | Studio runs no agent of its own.                            |
| Chat                            | A conversation with a harness: localixd's session, shown by the shared Localix Code chat.                           | `localixd` and the harness keep it, not Studio's database.  |
| Workbench                       | A product surface a mini app contributes.                                                                           | It exists only while its mini app is enabled.               |
| Work item                       | A typed editor-grid pane.                                                                                           | Each registered kind owns its component and state contract. |
| Composition root                | Bootstrap code selecting concrete infrastructure.                                                                   | Feature modules receive those dependencies.                 |

## Ownership contract

| Path                    | Owns                                                                                | Boundary                                                                |
| ----------------------- | ----------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `apps/api`              | Hono routes, domain services, the localixd bridge, persistence, and mini app hosts. | Chats are localixd's; the API carries them over the realtime socket.    |
| `apps/ui`               | React workspaces, typed panes, settings, and API/event clients.                     | It requests state from the API; it does not own durable domain state.   |
| `apps/desktop-tauri`    | Native window, release sidecar lifecycle, and desktop capabilities.                 | Development scripts start the API instead of the Rust shell.            |
| `site`                  | The website and its documentation pages, built from `docs/`.                        | It is not part of the desktop runtime and has its own install.          |
| `packages/change-feed`  | The durable change feed: notices written in the owner's transaction, consumers.     | It imports no API feature; the API supplies its registry and retry.     |
| `packages/store`        | The Store's contract: listings, plans, sources and the provider port.               | Every package kind implements the port; the package names no provider.  |
| `packages/mini-app-sdk` | The mini app manifest (`/app-manifest`) and host contribution contracts.            | A contribution exists only when its extension is installed and enabled. |
| `packages/cli`          | The `localix` launcher: it hands a path to the running desktop app.                 | It opens a deep link; it never starts a runtime or renders a session.   |

## How it works

### Release startup

```text
Tauri shell
  -> reserve a loopback port
  -> spawn the bundled Bun sidecar
  -> wait for LOCALIX_RUNTIME_READY
  -> release the UI runtime-ready barrier
  -> connect API clients
```

The desktop release waits for the sidecar readiness signal before the UI opens its core event
connection. In development, the Tauri code does not spawn that sidecar; workspace scripts own the
API process, and a development build of the UI holds its first reads on the same barrier by polling
the API's own `/health` (`apps/ui/src/shared/lib/runtimeReady.ts`) instead of failing into the
startup retry ladder.

The first capability snapshot names every enabled mini app's tools. Answering that means running
each mini app's `register()`, so the answer is kept on disk under `~/.localix/cache` and a launch
whose mini app code, config and host build are unchanged serves it without importing any backend
(`apps/api/src/features/mini-apps/inspection-store.ts`). The UI publishes the enabled set and tools
the moment that snapshot lands and registers each mini app's UI as its own artifact loads.

### API composition

`apps/api/src/bootstrap.ts` is the composition root. Its phases create infrastructure, registries,
the workspace, the localixd host, mini app hosts, the Store, the change feed and its relay, routes
and background timers. Features receive those dependencies rather than constructing storage or each
other's services themselves.

SQLite stores projects, mini app and Store state, settings, the vault, notifications, and other
local records through Kysely repositories. Production stores media bytes in a filesystem directory
next to the configured database file.

### Client transport

| Channel           | Mechanism                                                                      | Boundary                                                                    |
| ----------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------- |
| HTTP/RPC          | Request-response operations use shared API types, checked at build time.       | Route availability depends on the running API and enabled hosts.            |
| Core event socket | One retained `/rpc/ws` connection multiplexes subscriptions and WebSocket RPC. | It is the shared application channel, not the transport for terminal bytes. |
| Terminal stream   | Each terminal pane opens a dedicated WebSocket for its PTY session.            | The pane closes that socket when its stream lifecycle ends.                 |

The editor grid maps typed `WorkItem` records to pane components. Core panes are registered in the
UI registry; enabled mini apps can contribute additional pane types through the extension host.

#### A value crossing into the browser needs its own leaf

`@localixai/api/client` is a TYPE-ONLY barrel. Types erase, so importing one costs the web bundle
nothing; a VALUE import loads the module it lives in and everything that module imports. Because the
barrel re-exports from the API's own contracts, one value export there can reach the whole API
contracts, the mini-app-sdk backend, and through them `node:path` / `node:dns`. Vite does not fail
on that — it externalizes the builtin and hands the browser a stub that throws on first use
(`Module "node:dns" has been externalized for browser compatibility`).

So a constant, schema, or helper the UI needs at RUNTIME gets a narrow subpath in
`apps/api/package.json` (`./notification-contracts`, `./realtime-resources`, `./ws-frame`,
`./secrets-limits`, …), pointing at a module with few or no imports — never a re-export from
`client.ts`.

`scripts/browser-graph-guard.test.ts` enforces it by walking the module graph of everything the web
build pulls in — the HTML entry plus each `import.meta.glob` (feature contributions, UI surfaces) —
and failing on any `node:` import, with the chain that reached it.

### Chats and agents

Studio runs no agent. The `localixd` phase (`apps/api/src/bootstrap/localixd.ts`) starts or finds
the daemon, hosts Localix Code's chat core (`features/localixd/host.ts`) and carries the chat over
the realtime socket; the daemon runs your harness. Studio tells it the projects' folders, so a new
chat starts in one of them. Mini apps reach every chat's harness through the MCP endpoint at `/mcp`
(`features/mcp-server`); they create no session of their own.

## Configuration

Architecture checks are repository commands, not runtime settings.

| Command                      | Checks                                                                |
| ---------------------------- | --------------------------------------------------------------------- |
| `bun run check:architecture` | Package import boundaries and the UI layer rule.                      |
| `bun run check:docs`         | Internal subsystem references documented by the architecture checker. |
| `bun run build:site`         | Public documentation pages, links and anchors, and the website build. |

Mini app enablement changes which tools, hooks, and workbench panes the hosts register.
[Build a mini app](../extending/mini-apps.md) owns the mini app manifest fields and contribution
lifecycles; [Install Claude Code plugins](../extending/claude-code-plugins.md) says how the Store
installs a plugin, which Claude Code then runs.
[Plugins and mini apps](https://github.com/localixai/localix-studio/blob/main/docs/internals/plugins-and-mini-apps.md)
is the contract between the two.

## Limits

- The release desktop starts a local sidecar. Your harness runs on that machine, through `localixd`.
- The core event socket is multiplexed, while terminal panes use separate stream sockets. Treating
  all live traffic as one connection is incorrect.
- SQLite and filesystem stores are local process dependencies. This layout is not a distributed
  control plane or multi-node persistence design.
- The architecture checker validates import text and known package rules. It does not prove runtime
  behavior or dependency injection correctness.
- Extension surfaces are conditional. An installed mini app can be disabled or omit a contribution
  type.
- Tauri release startup and development startup deliberately differ. A failure reproduced in one
  path may not exercise the other.

## Related guides

- [Architecture principles, rules and audit](https://github.com/localixai/localix-studio/blob/main/docs/internals/architecture/README.md)
- [Environment and configuration](environment.md)
- [Workspace](../features/workspace.md)
- [Build a mini app](../extending/mini-apps.md)
- [Install Claude Code plugins](../extending/claude-code-plugins.md)
- [Plugins and mini apps](https://github.com/localixai/localix-studio/blob/main/docs/internals/plugins-and-mini-apps.md)

## Source of truth

- [API composition root](https://github.com/localixai/localix-studio/blob/main/apps/api/src/bootstrap.ts)
- [Desktop sidecar lifecycle](https://github.com/localixai/localix-studio/blob/main/apps/desktop-tauri/src-tauri/src/sidecar.rs)
- [Core event socket](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/api/eventSocket.ts)
- [Terminal stream pane](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/terminal/ui/TerminalPane.tsx)
- [Work-item registry](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/widgets/editor-grid/ui/registry.tsx)
- [localixd phase](https://github.com/localixai/localix-studio/blob/main/apps/api/src/bootstrap/localixd.ts)
- [Mini app manifest contracts](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/manifest/app.ts)
- [Architecture checker](https://github.com/localixai/localix-studio/blob/main/scripts/check-architecture.mjs)
- [Browser-graph guard](https://github.com/localixai/localix-studio/blob/main/scripts/browser-graph-guard.test.ts)
- [API export map (the leaves)](https://github.com/localixai/localix-studio/blob/main/apps/api/package.json)
