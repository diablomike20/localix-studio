# Build a mini app

A **mini app** is Localix's own application format: screens for the person, a native backend, agent
tools over Localix's APIs, a guide for the agent and declared commands. It is not a plugin. A
[Claude Code plugin](claude-code-plugins.md) gives the agent skills, commands, agents, hooks and
servers in Claude Code's format; the two share nothing. Use this page to write a mini app's manifest
and backend and to see what the host gives it. To install, switch on or remove mini apps, see
[Mini apps](../features/mini-apps.md). Localix's own mini apps are in the
[Localix marketplace](https://github.com/localixai/localix-marketplace).

**Trust boundary:** A mini app you add awaits your yes before its code runs; one the agent builds
for you starts enabled. A mini app's native backend runs as trusted code in the API process.

## Terminology

| Term                 | Meaning                                                                                           | Boundary                                                                   |
| -------------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Mini app             | A folder with one `.localix-mini-app/mini-app.json`: backend, screens, views, settings, commands. | Localix only. It holds no `.claude-plugin/`, skills or hooks.              |
| Guide                | A mini app's `guide.md`, read by the agent with `mini_app_guide` before it uses the app.          | Read on demand; the MCP instructions only name the app and say it has one. |
| Native backend       | A JavaScript or TypeScript module whose `register(ctx)` the API process loads.                    | Declared by a mini app's `backend`; not sandboxed.                         |
| Workbench            | A mini app's screen in the workspace, built from `ui/register.tsx`.                               | Opens as a tab; a rail screen can also become a Mac app.                   |
| Marketplace mini app | A mini app installed from a marketplace, the Localix marketplace's included.                      | Its installed copy lives in `~/.localix/mini-apps/` with yours.            |
| Plugin               | A Claude Code plugin, `.claude-plugin/plugin.json` and its components.                            | Not a mini app; see [Claude Code plugins](claude-code-plugins.md).         |

## What you can do

| Capability                  | Mechanism                                                                                                              | Boundary                                                                                                                                                                  |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Have the agent build one    | Describe what it should do, with the authoring plugin; see [Build with the agent](build-with-the-agent.md).            | Needs the authoring plugin from the [Localix marketplace](https://github.com/localixai/localix-marketplace); the app it installs is enabled at once and runs unsandboxed. |
| Add tools over Localix APIs | A mini app's `backend` exports `register(ctx)` returning `tools`; the agent reaches them through Localix's MCP server. | Native code runs in process and is not sandboxed.                                                                                                                         |
| Teach the agent your app    | Write the mini app's `guide.md`; long material goes in pages under `guide/`.                                           | The agent reads it with the `mini_app_guide` tool; nothing of it sits in every prompt.                                                                                    |
| Declare a mini app command  | Declare it under `commands` in `mini-app.json`, with its `description` and `prompt`.                                   | A slash command of your agent's harness, `/mcp__localix-studio__<app>__<command>` in Claude Code, and listed on the app's Store page.                                     |
| Add a native workbench      | Ship `ui/register.tsx`; the app builds the artifact and swaps it in place.                                             | Installed from a marketplace, or your own under `~/.localix/mini-apps` once on.                                                                                           |
| Add portable UI             | Declare sandboxed HTML `views`; each opens as a work-item tab.                                                         | A sandboxed view cannot use the host kit or native React registrations.                                                                                                   |
| Run as its own Mac app      | The person installs the mini app as an app; see [Mini apps as Mac apps](../features/mini-app-mac-apps.md).             | macOS only; the mini app needs a rail viewlet, its main screen.                                                                                                           |

## What you can build

A mini app can be anything from a calorie counter to a database client, and it is part of Localix
from its first build. Every chat already has an agent that reads files and images, so a mini app
keeps state, shows it and gives that agent tools; it needs no model, upload pipeline or OCR of its
own. A calorie counter is a `log_meal` tool and a screen: you send a meal photo, the agent reads it
with a model that accepts images and calls the tool. The workbenches and games of the
[Localix marketplace](https://github.com/localixai/localix-marketplace) are mini apps on the same
contract, and the larger ones run to tens of thousands of lines.

| What a mini app uses       | Through                                                                                             | Guide                                                                  |
| -------------------------- | --------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| The chat agent             | `tools` from `register(ctx)`, served to the harness as `<app>__<tool>` through Localix's MCP server | [Native module contract](#native-module-contract)                      |
| A turn started by the app  | `ctx.host.wake` with a message and the app's own tools                                              | [Wakes](mini-app-wakes.md)                                             |
| Questions to the agent     | `askAgent(ctx, …)`: a turn of the project's chat agent, answered with the app's own tools           | [Semantics](mini-app-semantics.md#ask-the-agent)                       |
| Search over its own items  | `ctx.semantic`: register its own items, `query` and `rank` them by their words                      | [Semantics](mini-app-semantics.md)                                     |
| Vault secrets              | `ctx.host.resolveSecret`, `storeSecret` (a free key only) and `bindSecret`                          | [Vault](../features/secrets.md)                                        |
| Storage per project        | `ctx.dataDir`, `ctx.projectStorage`, `ctx.host.workspaceScope` and `workspaces`                     | [One project's data](mini-app-ui.md#a-tab-that-belongs-to-one-project) |
| Change feeds and live push | `ctx.host.changes`, the store feed, `wsFrames` streams on Localix's one socket                      | [Sync](mini-app-sync.md)                                               |
| Search results             | `searchProvider` from `backend`                                                                     | [Native module contract](#native-module-contract)                      |
| Media                      | `ctx.host.media.getBytes(id)` for a media id it was handed; `putBytes` for what it produced         | —                                                                      |
| Files                      | `ctx.watchPath`, `host.fileEditors` for a file family                                               | [Watching files](#watching-files)                                      |
| Routes and screens         | `routeMount` with `routeValidator`; `ui/register.tsx` built against the host's kit                  | [Routes](mini-app-routes.md), [UI](mini-app-ui.md)                     |
| Its own Mac app            | **Install _Name_ as App** from its tab, rail button or the command palette                          | [Mac apps](../features/mini-app-mac-apps.md)                           |

**Availability:** `ctx.host` and its services are optional, so a backend checks before it calls.
`ctx.projectStorage` and `ctx.semantic` are on the context itself. Studio has no model of its own: a
mini app has something understood only by the project's chat agent, and search matches words.

## How it works

### Mini app or plugin

A mini app is what the person uses, in Localix's format; a plugin is what the agent uses, in Claude
Code's. A folder is one or the other: a folder with both `.localix-mini-app/` and `.claude-plugin/`
loads nothing and says why. A mini app tells the agent how to use it in its `guide.md`, not in
skills; the instructions of Localix's MCP server list each enabled mini app in one line, marked when
it has a guide, and the agent reads the guide with `mini_app_guide` before it first uses the app.
The
[contract](https://github.com/localixai/localix-studio/blob/main/docs/internals/plugins-and-mini-apps.md)
records the rules.

Tools over Localix's APIs, settings or a screen make a mini app; skills, commands, hooks and MCP
servers for any agent make a [plugin](claude-code-plugins.md). For a workbench, the authoring
plugin's `create` command forks its Daily Log template into a new folder and installs it when it
passes its checks; see [workbench UI](mini-app-ui.md).

### A minimal mini app

A mini app is its own folder, with no plugin in it: `.localix-mini-app/mini-app.json`, `guide.md`,
`backend/index.ts`.

```json
{
  "name": "calorie-counter",
  "version": "0.1.0",
  "description": "Logs meals and their calories.",
  "apiVersion": 3,
  "category": "utilities",
  "backend": "./backend/index.ts"
}
```

`guide.md` is plain Markdown for the agent: when to call `log_meal`, what to extract from a meal
photo, and what to tell the person afterwards. The backend gives the agent that tool:

```ts
import { appendFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { MiniAppContext } from '@localixai/mini-app-sdk/backend'

export function register({ z, defineTool, dataDir }: MiniAppContext) {
  return {
    tools: [
      defineTool({
        name: 'log_meal',
        description: 'Record a meal the person ate, with its items and estimated calories.',
        inputSchema: z.object({ items: z.array(z.string()), calories: z.number() }),
        mutates: true,
        classify: () => ({ effect: 'host' }),
        async execute(_toolCallId, input) {
          const entry = { at: new Date().toISOString(), ...input }
          await appendFile(join(dataDir, 'meals.jsonl'), `${JSON.stringify(entry)}\n`)
          return { content: `Logged ${input.calories} kcal.` }
        },
      }),
    ],
  }
}
```

`mutates` and `classify` (here `host`: the app's own data) become the MCP annotations of the tool.
Your harness reads them to decide whether to ask the person; Localix has no permission gate of its
own. An installed backend has no repository dependency tree: use relative modules and built-in
modules only, or pre-bundle dependencies.

### The app layer

A mini app that keeps a list does not write its routes, storage or live updates. With
`"apiVersion": 2` or later, the SDK's app layer turns a declared collection into all three. This is
how the Daily Log template of the authoring plugin is built:

```ts
import {
  createMiniApp,
  defineCollection,
  type MiniAppContext,
} from '@localixai/mini-app-sdk/backend'

const mealsSpec = defineCollection({
  name: 'meals',
  item: mealSchema,
  input: mealInputSchema,
  create: (input, { id, now }) => ({ ...input, id, at: input.at ?? now.toISOString() }),
  scope: 'app',
  search: (meal) => `${meal.name} ${meal.note}`,
})

export function register(ctx: MiniAppContext) {
  const app = createMiniApp(ctx)
  const meals = app.collection(mealsSpec)
  return app.registration({ tools: createTools(ctx, meals) })
}
```

`meals` has `list`, `get`, `add`, `update`, `remove` and `search`, for the tools to call.
`app.registration` mounts `GET` and `POST` on `/rpc/<app>/meals` and `PATCH` and `DELETE` on
`/rpc/<app>/meals/:id`, each answering with the whole list. It also adds the feed that updates an
open screen when a tool writes and the index that finds items by their words. `scope: 'project'`
keeps one list per project instead, and `routes` or `backend` fields add anything else.

`askAgent` from the same module starts a turn of the project's chat agent, and answers `missed` with
the reason when the load cannot wake a chat. `@localixai/mini-app-sdk/backend/testing` tests the
backend through what the agent and the screen do: `testMiniAppContext`, `callTool`, `requestRoute`
and `fakeSemantic`. The screen's side (`useCollection`, `screenUi`) is in
[Build workbench UI](mini-app-ui.md#what-you-can-do).

### Scope and enablement

| Scope      | Mini app folder                        | Also visible                                        |
| ---------- | -------------------------------------- | --------------------------------------------------- |
| Project    | `<project>/.localix/mini-apps/<name>/` | Your own and the ones installed from a marketplace  |
| Everywhere | `~/.localix/mini-apps/<name>/`         | The ones installed from a marketplace are kept here |

A project sees your personal mini apps as well as its own. On a name collision yours wins and the
project's copy is hidden, so a repository cannot run its code under a permission you gave your own
app. A mini app keeps its data in `~/.localix/mini-apps-data/<name>/`, which outlives updates and
reinstalls. A personal mini app has one configuration in every project; a `secret` setting is kept
in the [vault](../features/secrets.md). Use the Store (Mini apps) or
[the Store's Mini apps shelf](../features/mini-apps.md) to switch one on or off and configure it;
after copying a folder into a root, restart Localix so it is read.

### Native module contract

`register(ctx)` may return these contributions:

| Return field | Effect                                                                  | Boundary                                                     |
| ------------ | ----------------------------------------------------------------------- | ------------------------------------------------------------ |
| `tools`      | Adds validated model-facing tools, served through Localix's MCP server. | Named `<app>__<tool>` for the agent.                         |
| `backend`    | Adds routes, a search provider, live streams and capabilities.          | Wired once per app, on boot and on every enable and disable. |

Import SDK contracts with `import type` from `@localixai/mini-app-sdk/backend`; runtime values (`z`,
`defineTool`, config, helpers, paths, logging, UI intents, OAuth) come from `ctx`; `hono`, `zod` and
the SDK are the host's instances. The host calls `register(ctx)` more than once and reuses the
module: keep what a person creates under `ctx.dataDir`
([one project's data](mini-app-ui.md#a-tab-that-belongs-to-one-project) under `ctx.projectStorage`),
a warm service at module scope. `execute` takes the call id, then input.

[the SDK](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/) owns the
types.

### Results a tool reports

The harness shows a call with `isError: true` as failed, so keep it for a call that did nothing
because the model got it wrong. The Localix marketplace's game and board tools follow these rules:

| Case                                                                  | Report                                                                                            |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| A batch whose later step is refused after earlier steps changed state | Success: what the earlier steps did, then which step was not run and why.                         |
| A step the model could not predict (a random tile, a sunk ship)       | Skip it or stop the batch there; do not fail the call.                                            |
| Control passes to someone else mid-batch (a new game the user opens)  | Stop the batch and report it as success.                                                          |
| A lookup that finds nothing (no connection configured)                | A plain answer, not an error.                                                                     |
| The same input that changes state on every call (a list of moves)     | Declare `behaviorHints: { idempotentHint: false }`; it reaches the harness as the MCP annotation. |

A tool that produced something to look at offers it with `ctx.ui.offer({ uri, label })`. Returned as
`details` or under `details.reveal`, beside other data, the host appends `App view: <uri>` to the
model's result unless the content already names the URI; `details` reaches the harness as the call's
structured content. An app never opens a view itself; the agent gives the person that `localix://`
link, and the person opens it.

### Identity the host binds

An app that records who acted, or streams someone's own data, must not read that identity from model
or client input. The host binds it:

| Seam                                                                                                                                                                    | Answer                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| [`context.project`](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/agent-tool.ts) in `execute`                                 | The project whose folder the calling chat runs in, when it is filed in one |
| [`start(params, send, { userId })`](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/ws-frame-registry.ts) on a `wsFrames` entry | The host-supplied Localix user ID of the socket                            |

### Watching files

A backend that reacts to files changing — logs it tails, a folder another program writes — uses
`ctx.watchPath(path, recursive, onEvent, onError)`, never `node:fs.watch`: Bun's recursive
`fs.watch` on macOS delivers only part of a burst. The host's watcher (FSEvents, inotify,
ReadDirectoryChangesW) reports every change and calls `onError` when events may have been lost;
re-read once there. A backend keeps the one it was given. To push a change to an open view, use
[a live stream](mini-app-ui.md#a-live-stream-of-your-own).

### UI paths

| UI path             | Authoring form                                                       | Availability                        |
| ------------------- | -------------------------------------------------------------------- | ----------------------------------- |
| Sandboxed view      | A mini app `views` entry pointing to an HTML file                    | Installed mini apps                 |
| Native workbench UI | `ui/register.tsx`, built into an artifact ([guide](mini-app-ui.md))  | Mini apps the user enabled          |
| Keyboard ownership  | `@localixai/mini-app-sdk/ui/focus` claims the keyboard for a surface | Host and extensions share one stack |

A sandboxed view uses `acquireLocalixApi()` for theme events, its project, scratch state, a prompt
for the project's chat, and same-app backend actions. See
[Build a sandboxed HTML view](sandboxed-views.md) for the bridge, scope rules, CSP and limits.

## Configuration

All paths are relative to the mini app's folder and confined to it.

### Mini app manifest

`.localix-mini-app/mini-app.json` in the folder (`miniAppManifestSchema`,
`@localixai/mini-app-sdk/app-manifest`) refuses unknown keys, a plugin's `skills` or `hooks` among
them:

| Field                    | Shape                                                     | Effect and boundary                                                                                                                                                                                                                                                                                  |
| ------------------------ | --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                   | string, required                                          | Letters, numbers, dashes or underscores; the namespace of its tools and commands.                                                                                                                                                                                                                    |
| `version`, `description` | string, required                                          | The app's version, and what it does, shown in Settings and in the agent's listing.                                                                                                                                                                                                                   |
| `displayName`, …         | `author`, `homepage`, `repository`, `license`, `keywords` | Display fields; a published `homepage` is an `https://` address.                                                                                                                                                                                                                                     |
| `icon`                   | path in the folder                                        | The app's icon in the store, Settings and its Mac app. Required to publish; see [icon](mini-app-publishing.md#icon-and-screenshots).                                                                                                                                                                 |
| `screenshots`            | `{ path, caption? }` array; max 10                        | Shown on the app's store page at their own resolution; `.png`, `.jpg` or `.webp`, ≤5 MB each.                                                                                                                                                                                                        |
| `tags`                   | string array; max 8                                       | Lower-case words joined by dashes; the store filters and searches by them.                                                                                                                                                                                                                           |
| `apiVersion`             | positive integer                                          | Targets [the contract](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/mini-app.api.md), currently `3`: agent tools are served through Localix's MCP server and a mini app's scope is the project, with no chat session. A newer version blocks loading; omission warns. |
| `category`               | `development`, `data`, `content`, `utilities` or `games`  | Groups workbenches in the rail's tools menu; one per app.                                                                                                                                                                                                                                            |
| `surfaces`               | string array; `['agent']`                                 | `workbench` adds a screen. Unknown values are retained.                                                                                                                                                                                                                                              |
| `private`                | boolean                                                   | Keeps an authoring scaffold out of packaging.                                                                                                                                                                                                                                                        |
| `backend`                | string or string array                                    | The native entrypoint(s) exporting `register(ctx)`; a package names the built `.mjs`.                                                                                                                                                                                                                |
| `guide`                  | path; `./guide.md`                                        | The agent's guide; pages it links live in `guide/<page>.md`.                                                                                                                                                                                                                                         |
| `config`                 | config-option map                                         | Settings delivered through `ctx.config`.                                                                                                                                                                                                                                                             |
| `commands`               | map keyed by command name                                 | Each `{ prompt, description? }`; the prompt takes `${arguments}`.                                                                                                                                                                                                                                    |
| `views`                  | view array; max 6                                         | Sandboxed iframe UI, each a work-item tab; HTML capped at 1.5 MiB.                                                                                                                                                                                                                                   |
| `promptSections`         | `{ title, content }` array; max 3                         | Static text added under the app's name to the instructions of Localix's MCP server; title max 80, content max 2,000 characters.                                                                                                                                                                      |
| `fileAssociations`       | association array                                         | File types the app opens inside Localix. The Store offers the app for such a file; they never reach the operating system.                                                                                                                                                                            |

The native UI is found by convention at `ui/register.tsx`. A `views[]` entry is
`{ id, title, file, icon? }`; a `fileAssociations[]` entry is
`{ ext, name, description?, mimeType?, role?, rank? }` with `role` `Editor`, `Viewer`, `Shell` or
`None` and `rank` `Owner`, `Default`, `Alternate` or `None`. An `ext` is an extension (`docx`), one
of several parts (`request.json`, which `package.json` is not) or a whole file name (`dockerfile`).
Declare every kind your UI opens with `host.fileEditors` or `host.fileFormats`: packing copies the
list into the marketplace, and when someone opens a file of that kind that nothing they have opens,
the file tab offers your app with **Install**. Rank a kind `None` to open it without being offered
for it ([the Store](../features/store.md#an-app-for-a-file)).

### Config options

| Field         | Type and default                                                | Effect                                      | Boundary                                                    |
| ------------- | --------------------------------------------------------------- | ------------------------------------------- | ----------------------------------------------------------- |
| `type`        | `string`, `number`, `boolean`, `directory`, or `file`; `string` | Selects the editor and scalar type.         | `directory` and `file` still store strings.                 |
| `description` | string; empty                                                   | Explains the field.                         | Empty text produces a warning.                              |
| `required`    | boolean; `false`                                                | Warns when no effective value exists.       | A missing value does not itself block loading.              |
| `secret`      | boolean; `false`                                                | Masks the value in API responses.           | Native code receives the value; avoid defaults for secrets. |
| `default`     | string, number, or boolean                                      | Supplies an initial effective value.        | Match the declared type yourself.                           |
| `title`       | string, optional                                                | Supplies a human-readable label.            | Rendering hint.                                             |
| `multiple`    | boolean, optional                                               | Marks a field as accepting multiple values. | Hint only; storage remains scalar.                          |
| `min`, `max`  | number, optional                                                | Supplies numeric bounds.                    | Hints; stored values are not checked against them.          |

### Commands

A mini app's command lives in `mini-app.json`: a `description` and a `prompt`. Localix's MCP server
serves each command of an enabled mini app as a prompt named `<app>__<command>` (a nested name's `:`
becomes `_`), so it appears in the chat as a slash command of your harness:
`/mcp__localix-studio__<app>__<command>` in Claude Code. Running it sends the command's prompt with
`${arguments}` replaced by what you typed after it. The Store lists a mini app's commands on its
page.

### Earlier layouts

A `.localix-app/app.json`, a root `mini-app.json` or a root `plugin.json` is not read. A folder
without `.localix-mini-app/mini-app.json` is not a mini app, and one with both `.localix-mini-app/`
and `.claude-plugin/` loads nothing.

### Test and package

A mini app brings its own tests; run them with `bun test` in its folder, or let the authoring
plugin's `check` command run every gate. Bundle any package dependencies into the backend and point
`backend` at that file. To offer it to others, pack it into a marketplace: see
[Publish a mini app](mini-app-publishing.md).

## Localix's own mini apps

Localix ships no mini app. Localix's own mini apps and plugins live in the
[Localix marketplace](https://github.com/localixai/localix-marketplace), a repository whose releases
publish a mini app marketplace. The Store reads that marketplace by default, and its apps install,
update and are verified like any other marketplace's. They are written against the same SDK and kit
as yours, so their source is a reference for the contract on this page; their own guides live in
that repository.

## Limits

- Native tools and backends run as trusted local code; allowing a mini app is consent, not
  isolation. One you installed awaits your yes with its code not imported, and the agent can offer
  the approval through `Configure`. Its tools stay unknown until then.
- A `secret: true` config value is masked in API responses but stored with the mini app's settings
  and supplied to trusted native code. Use the vault host service when a backend needs vault
  semantics.
- File associations from installed mini apps are inert: desktop handlers are fixed at bundle build.
- An installed backend cannot assume repository packages are available at runtime.

## Related guides

- [Mini apps](../features/mini-apps.md)
- [Build with the agent](build-with-the-agent.md)
- [Publish a mini app](mini-app-publishing.md)
- [Build workbench UI](mini-app-ui.md)
- [Mini apps as Mac apps](../features/mini-app-mac-apps.md)
- [Claude Code plugins](claude-code-plugins.md)

## Source of truth

- [Mini app manifest schema](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/manifest/app.ts)
- [Discovery and scope rules](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mini-apps/discovery.ts)
- [Trust and enable state](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mini-apps/catalog.ts)
- [Runtime loader](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mini-apps/loader.ts)
- [Where mini apps live](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mini-apps/paths.ts)
- [Backend context](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/context.ts)
  and
  [host services](https://github.com/localixai/localix-studio/blob/main/packages/mini-app-sdk/src/backend/host-services.ts)
