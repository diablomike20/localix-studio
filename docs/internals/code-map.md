# Code map for contributors

This page names the modules a change usually passes through, so you do not have to reconstruct the
architecture by reading a dozen files. [Architecture](architecture.md) explains the system, and this
page says where to put a change.

## Commands

```bash
bun run dev                  # native desktop app (Tauri)
bun run dev:workspace        # API and UI dev servers without the desktop shell
bun run test                 # every workspace's unit tests, the scripts workspace included
bun run test:integration     # real processes, PTYs and watchers, every workspace
bun run check:size           # product code under the 500,000-line budget (comments not counted)
bun run type-check           # tsc across workspaces (`check:tests` covers test files)
bun run lint:changed         # oxlint on files that differ from main, the fast local loop
bun run format               # oxfmt --write
```

Run one test from the repository root so `bunfig.toml`'s preload and vendor ignore apply:

```bash
bun test apps/api/src/features/localixd/wake-target.test.ts   # one file
bun test apps/api/src/features/projects                       # a path substring, not a directory
bun test apps/ui/src/pages/workspace -t "project"             # filter by test name
```

`bun test <filter>` matches substrings, so keep filters specific. Turbo caches test and build
results, so suspect the cache when a failure disappears without an edit.

## Runtime shape

Studio runs no agent of its own. A Bun and Hono API (`apps/api`) owns the workspace (projects,
files, terminals, language servers, previews), the Store, the mini apps, secrets, notifications and
one multiplexed websocket (`/rpc/ws`) that carries every live update. The chat is Localix Code's:
`apps/api/src/features/localixd/host.ts` hosts its core and carries it over that socket, and the
daemon [localixd](https://github.com/localixai/localixd) runs the person's own agent (Claude Code,
Codex, any ACP agent). The React workspace (`apps/ui`) is a typed Hono RPC client over the API, and
renders the chat with `@localix-ai/code-ui` in `features/chat/ui/ChatPane.tsx`; the chat's packages
(`@localix-ai/code-*`) are Localix Code's, taken from npm at one exact version. `apps/desktop-tauri`
wraps both as the shipped app, and `site/` is the product and documentation website. Everything
persisted lives under `~/.localix` (`localix.db`, the vault, `mini-apps/` for mini apps). This
repository holds no mini app and no plugin: Localix's own live in the
[Localix marketplace](https://github.com/localixai/localix-marketplace) and install from it like
anyone's.

A [mini app installed as a Mac app](mini-app-mac-apps.md) is a mini app installed as its own macOS
app: a generated bundle whose executable is a clone of the desktop binary. `app_runner*.rs` is that
binary's app mode (window, glass, menu, the page served from the host's UI build); `app_bundle*.rs`
and `app_icon.rs` install, refresh and remove the bundles. The page is the workspace, driven by
`shared/lib/standaloneApp.ts` and `pages/workspace/model/useStandaloneApp.ts`; each app's work lives
in a project of its own (`shared/lib/standaloneAppProject.ts`). Install actions and icons live in
`features/standalone-mini-apps/`.

An extension is a [plugin or a mini app](plugins-and-mini-apps.md), never both. A Claude Code plugin
is installed into the person's own Claude Code by the `claude plugin` command
(`apps/api/src/features/claude-plugins/`); Studio never reads or writes Claude Code's files. A mini
app is `.localix-mini-app/mini-app.json` (`@localixai/mini-app-sdk/app-manifest`) with its
`guide.md`, which the agent reads through the guide tool (`features/mini-apps/guide-tool.ts`). Mini
apps are found and read by `apps/api/src/features/mini-apps/discovery.ts`. Making a mini app is not
the core's: the authoring plugin of the Localix marketplace scaffolds, checks and builds one from
the mini app kit, whose validation tools are `features/mini-apps/kit-tools.ts`, and
`features/mini-apps/local-install.ts` installs the package it builds.

## Boot is phased

`apps/api/src/bootstrap.ts` composes the `bootstrap/*` phases in order: infra, registries, workspace
(projects, files, terminals, language servers, previews), localixd, the mini app hosts, the store,
and the search registry (`boot/search.ts`). The change-feed consumers (`relay`, `project-followers`)
are subscribed after them, and what needs the server's address (the MCP endpoint handed to localixd,
the mini apps' start, retention and timers) runs once it listens.

## The chat is localixd's

`features/localixd/host.ts` creates the chat core, and `bridge.ts` is what passes between the chat's
pages and Studio's window besides the core's own messages (open a file or a diff in the editor, put
text in a terminal, copy, notify). `daemon/` finds and starts the daemon (`locate.ts`,
`process.ts`). `ask.ts` is a one-shot question on a connection of its own, for a mini app's
decision. `wake-target.ts` picks the chat open in a project's folder, so a wake finds the chat of
that project. Chats start in the folder of a project, which `bootstrap/localixd.ts` tells the daemon
again whenever a project changes.

## A mini app's tool path to the agent

`bootstrap/mini-app-mcp.ts` turns every loaded mini app's agent tools into one toolset;
`features/mcp-server/` serves it as the MCP server `localix-studio` (`/mcp`, bearer token,
registered with localixd after the server listens). The harness decides whether to ask the person
from the tool's MCP annotations. A mini app starts a turn through
`features/mini-apps/mini-app-wake.ts`, which delivers into the chat open in the project's folder,
and asks a question through `features/mini-apps/decision-host.ts`.

## Streaming and the read model

[Client/server interaction and workspace synchronization](client-server-sync.md) maps every
transport, shared read model, window-owned state and recovery rule. Shared resource mutations are
announced by their owners on the change feed and relayed to topics in `features/realtime/relay.ts`;
client adapters use `shared/api/resourceSync.ts` over the existing socket and re-read on a poke.

## The UI

The UI is feature-sliced: `app`, `pages`, `widgets`, `features`, `entities` and `shared`.
`entities/project` and `entities/workspace-grid` (the grid store, scoped by project) sit below the
features that read them. The workbench page is `pages/workspace`; the URL is `/project/<id>/...`
(`shared/routing/routes.ts`). Server calls go through the typed client in `shared/api/client.ts`. A
response is read with `unwrap`, whose type comes from the route itself, so renaming a field in an
API route is a type error where the UI reads it. Write no type argument for it and fetch no `/rpc/`
URL by hand; `scripts/api-contract-guard.test.ts` fails on both.

The shared mini app runtime is `@localixai/mini-app-sdk/ui`, and `apps/ui` never names a specific
mini app. The rules for menus and for marking a recommended step are in
[Visual system](visual-system.md).

## Shared leaves

`apps/api/package.json` exports narrow subpaths (`./notification-contracts`, `./recovery`,
`./realtime-resources`, `./localixd-bridge` and others) so the browser imports the one owner of a
rule instead of the server bundle. When both sides need the same rule, give it a leaf and delete the
copy.

## Where to touch for a typical change

| Change                   | Path through the code                                                                                                                                                                                                                                                                                                                                      |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| What the chat can do     | Not here: the chat is Localix Code's (`@localix-ai/code-*` on npm). Studio's part is `features/localixd/` (host, bridge, wake target) and `apps/ui/src/features/chat/` (the pane and the commands it runs in the window)                                                                                                                                   |
| A mini app's agent tool  | The tool is the mini app's (`@localixai/mini-app-sdk/backend`); the host side is `bootstrap/mini-app-mcp.ts`, `features/mcp-server/` and `features/mini-apps/tool-policy.ts`                                                                                                                                                                               |
| A live resource          | The owner records a change on the change feed; `features/realtime/relay.ts` pokes the topic; the UI re-reads it through `shared/api/resourceSync.ts`                                                                                                                                                                                                       |
| A project-scoped surface | The grid store (`entities/workspace-grid`) keys it by project, and `shared/routing/routes.ts` gives it its path under `/project/<id>`                                                                                                                                                                                                                      |
| A mini app capability    | Not in this repository: a mini app (`mini-app.json`, `guide.md` with pages in `guide/`, `backend/index.ts`, `ui/register.tsx`) is written against the `@localixai/mini-app-sdk` contract in its own repository, such as the Localix marketplace; this repository changes the SDK and the kit, and installed copies run from `~/.localix/mini-apps/<name>/` |
| A schema change          | a new file in `apps/api/migrations/` + `db/types.ts`; no existing migration is ever renamed, edited or deleted, because `bun run dev` has already run it on your database (`migration-ledger.ts` refuses to boot, `migration-freeze.test.ts` refuses in CI); see `apps/api/migrations/README.md`                                                           |

Markdown grammar and rendering come from the `flowdown` package; the workspace owns mentions, links,
checklists, diagrams' controls and content actions (`apps/ui/src/shared/ui`) and their look
(`apps/ui/src/app/markdown.css`), while `site/src/pages/docs` owns documentation links and layout.
See [Shared Markdown](../extending/markdown.md).
