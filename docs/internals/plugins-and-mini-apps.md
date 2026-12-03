# Plugins and mini apps

Localix has two kinds of extension, and they share nothing: no manifest, no folder, no record, no
route, no settings form and no code path.

- A **plugin** is a Claude Code plugin: skills, commands, agents, hooks, MCP and LSP servers, output
  styles and the rest of what Claude Code defines. Claude Code owns the format and runs the plugin.
  Localix does not read it: it installs, updates, enables, disables and removes plugins by driving
  Claude Code's own `claude plugin` command, and shows them in the Store.
- A **mini app** is a Localix application: screens, a native backend, agent tools over Localix's
  APIs, a guide for the agent and commands. It is Localix's own format and means nothing to Claude
  Code.

A mini app does not contain, name or depend on a plugin, and a plugin knows nothing of mini apps.

This page is the contract for the split. The status table at the end says what is already true.

Localix's own plugins and mini apps are not in this repository. They live in the
[Localix marketplace](https://github.com/localixai/localix-marketplace) and install, update and are
trusted from its marketplace like anyone's. The core knows only that repository, as a trusted
default source (`LOCALIX_MARKETPLACE` in `packages/store/src/default-sources.ts`), and names none of
its plugins or mini apps. What the core publishes for them is the mini app SDK and the mini app kit.

## Rules

| Id  | Rule                                                                                                                                                                                                                                                                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| X1  | `features/claude-plugins` and `features/mini-apps` never import each other, and `packages/mini-app-sdk` knows nothing of plugins. Machinery both need (pinned downloads, archives, git) lives in a neutral lib.                                                     |
| X2  | A folder is one or the other. A mini app folder holds no `.claude-plugin/`; a plugin folder holds no `.localix-mini-app/`. The loader refuses a folder with both and says why.                                                                                      |
| X3  | Each layer has its own records, routes, storage, settings page, slash command and model-facing names. Nothing is "an extension" that could be either.                                                                                                               |
| X4  | The core names no mini app. A feature that needs one (a task board) asks for a capability a mini app declares, never for a mini app by name.                                                                                                                        |
| X5  | Localix ships no mini app and hosts no marketplace. Every mini app, first-party included, is installed and updated from a marketplace; Localix's own come from the Localix marketplace.                                                                             |
| X6  | No Claude Code plugin semantics in Localix. How a plugin is read, its variables substituted, a hook's output judged or a frontmatter field honoured is Claude Code's; Localix asks the `claude` command through `features/claude-plugins` and keeps host glue only. |
| X7  | Retired with the plugin kit. Localix imports no plugin-format library, so there is no kit boundary left to hold; the `claude` command is the one way in (X6). The id stays so a citation of it still resolves.                                                      |

`scripts/architecture-rules.test.ts` enforces X1 (`scripts/architecture/layer-rules.ts`), with a
baseline in `scripts/architecture-baselines/x1.json` that only shrinks and is now empty: the
`localix://` address grammar both sides name lives in `packages/uri` (the SDK re-exports it for mini
apps). The loaders enforce X2.

The same test enforces X6 (`scripts/architecture/plugin-semantics-rules.ts`). It looks for the
format's markers in code (strings and regex literals count, read with their escapes removed so
`\$\{CLAUDE_PLUGIN_ROOT\}` is caught; comments do not): `$ARGUMENTS`, `CLAUDE_SKILL_DIR`,
`${CLAUDE_PLUGIN_ROOT}`, `CLAUDE_PLUGIN_DATA`, `CLAUDE_PROJECT_DIR`, `CLAUDE_ENV_FILE`, a
`${VAR:-default}` pattern, `user_config.`, `hookSpecificOutput`, `permissionDecision`, `hooks.json`,
`disable-model-invocation`, `allowed-tools`, `SKILL.md`, `plugin.json`, `.mcp.json`, `headersHelper`
and `force-for-plugin`. A bare `${NAME}` is not a marker: Localix's own mini app manifests and
`.npmrc` use it. It reads `apps/api/src`, `apps/ui/src` and `packages/`, tests and testing helpers
excepted. Its baseline, `scripts/architecture-baselines/x6.json`, has one entry, which stays:
`features/mini-apps/folder.ts` spells `plugin.json` to tell a mini app's folder from a plugin's
(X2).

## Plugins

| Part          | Where                                                                                                                                                      |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Format        | Claude Code's. Localix keeps no reader of it.                                                                                                              |
| Runtime       | `apps/api/src/features/claude-plugins/`: runs `claude plugin …` (`cli.ts`, `commands.ts`) and reads back what Claude Code knows (`claude-state.ts`).       |
| Disk          | Claude Code's own plugin and marketplace folders.                                                                                                          |
| Localix's own | The Localix marketplace's plugins, a default source of the Store (`LOCALIX_MARKETPLACE`): they install and update like any plugin, with no special origin. |
| Surfaces      | The Store (Plugins and the capability shelves) through the Store's provider port (`provider.ts`, `listing.ts`, `sources.ts`).                              |
| Agent         | Claude Code's: what a plugin gives the model is up to Claude Code and your harness, not Localix.                                                           |

Sources are read from `claude plugin marketplace list --json` (`catalog.ts`), and adding, updating
and removing one runs the matching `claude plugin marketplace` command (`source-actions.ts`).
Installing, updating, enabling, disabling and removing a plugin run `claude plugin install`,
`update`, `enable`, `disable` and `uninstall` in the folder the scope names, through one `Act`
(`commands.ts`, called from `provider.ts`); what Claude Code said when it failed becomes the Store's
refusal. Without a `claude` command on the machine the Store says so and installs nothing
(`CLAUDE_MISSING`). The installed list is read back from Claude Code (`claude-state.ts`), so a
plugin installed outside Localix shows too.

A Localix plugin is still only a plugin. The authoring plugin of the
[Localix marketplace](https://github.com/localixai/localix-marketplace) is where mini apps are made:
its skills, reviewer agent, edit hook and `mini-app` command scaffold, check, build, pack and
install them, and it imports no Localix code, so X1 and X2 hold: no code path joins the two layers,
and its folder holds no `.localix-mini-app/`. It reaches Localix only through data — the mini app
kit each release publishes, whose `tools/authoring.mjs` carries Localix's own validation
(`features/mini-apps/kit-tools.ts`), the version and contract digest `GET /health` reports, and
`POST /rpc/mini-apps/install-local` — so it lives and changes outside this repository. The app does
not carry the kit: a mini app installs the release's kit it is built against. The core keeps no
authoring: no build tool for the agent and no mini app creation command (X3: creating is the
plugin's command).

### The mini app contract

What a mini app may rely on is one committed text,
[`packages/mini-app-sdk/mini-app.api.md`](../../packages/mini-app-sdk/mini-app.api.md), as VS Code
keeps its extension API in one declaration file. It is read out of the staged kit
(`scripts/mini-app-contract.mjs`): every Localix module a mini app may import with each export's
declaration, the Localix types those declarations name, the third-party packages the host lends and
their versions, and the modules the host serves at runtime. The kit carries the same text as
`API.md` and its digest in `kit.json`; the API reports the committed one's digest
(`apps/api/src/lib/mini-app-contract.ts`) in `GET /health`, so the authoring plugin tells whether a
mini app's kit is exactly the running Localix's.

`bun run check:mini-app-contract` stages the kit and compares. A contract that moved fails until
`--write` records it, and a move that breaks a mini app built against the committed one — a module,
export, served name or lent package taken away, a lent package's major version, a property removed
or made required, an argument a function now requires, a module served for the first time — is
refused, written or not, until `MINI_APP_API_VERSION` moves too. Every CI run checks it; a release
checks the kit it is about to publish against it, then checks the Localix marketplace's mini apps
against that kit, and publishes neither on a failure. The marketplace checks its mini apps against
the kit of `main` every night.

## Mini apps

### Format

```text
weather/
  .localix-mini-app/
    mini-app.json    name, version, apiVersion, category, backend, commands, settings
  guide.md           what the agent needs to know to use the app
  icon.svg
  backend/index.ts   register(ctx): tools, routes, services, channels, hooks
  ui/register.tsx    the screens
  shared/            code the backend and the UI both import
```

- `.localix-mini-app/mini-app.json` is the only manifest, validated by
  `packages/mini-app-sdk/src/manifest/`. Paths in it are relative to the folder that holds
  `.localix-mini-app/`.
- `guide.md` tells the agent which tool does what and what to tell the person. It is read on demand:
  the MCP server's instructions list each enabled mini app in one line, marked when it has a guide,
  and the agent reads one with the `mini_app_guide` tool before it first uses the app.
- A **command** is declared in `mini-app.json`: its `description` and its `prompt` (with
  `${arguments}`, Localix's own placeholder, not a skill's `$ARGUMENTS` (X6)). Localix's MCP server
  serves it as a prompt, `<app>__<command>`, which the harness offers as a slash command
  (`/mcp__localix-studio__<app>__<command>` in Claude Code).
- A tool's description says what the tool does; `guide.md` says when to use it.

### Runtime

| Part     | Where                                                                                                                                                                                                                        |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| SDK      | `packages/mini-app-sdk` (`@localixai/mini-app-sdk`): manifest, backend and UI contracts. The host serves its modules.                                                                                                        |
| Runtime  | `apps/api/src/features/mini-apps/`: the registry of enabled apps, install and update, marketplaces, backend host, UI artifacts, views, the kit.                                                                              |
| Backend  | `register(ctx)` is the one entry. The backend host runs it once per scope (the global one and each project) on boot, on every enable and disable, and when the backend is rebuilt or its settings change.                    |
| Disk     | `~/.localix/mini-apps/<name>/` (the installed build) and `~/.localix/mini-apps-data/<name>/` (its state).                                                                                                                    |
| Surfaces | `/rpc/mini-apps`, the Store (Mini apps).                                                                                                                                                                                     |
| Agent    | Backend tools, served to the harness behind localixd by Localix's MCP server (`features/mcp-server`, `bootstrap/mini-app-mcp.ts`) as `<app>__<tool>`; `guide.md` through its `mini_app_guide` tool; commands as its prompts. |

### State and events

Mini apps follow the [architecture](architecture/README.md) like any owned model (P5, P7, P11):

- `features/mini-apps` is the one owner of the `mini-app` entity, `{ id: <name>, scope }`. Every
  install, update, removal and settings change records that notice; whether one may run is a
  `capability.rule` notice (`mini-app:<name>`).
- The relay turns a `mini-app` notice into the `mini-apps` client resource and moves the capability
  revision. Every surface (the rail, the Store (Mini apps), the catalog) re-reads the list from the
  owner; none patches another's state (C6).
- The backend host, the channel host and the contribution sync are reactors on those notices, each
  with its own cursor, never a callback from the writer (C5).
- An install or update in flight is in-memory status: the Store indexes its job and pokes `store`,
  and the client pulls the Store's activity (`/rpc/store/activity`), as the local models do.

### Package format v1

What a mini app is, fixed so a host can install, update and refuse one without running it:

- **`.localix-mini-app/mini-app.json`** (strict schema): `name` is the identity, `version` (semver)
  the only version, `apiVersion` the host API it was built against.
- **The archive** a marketplace distributes: `.localix-mini-app/mini-app.json`, `guide.md`,
  `guide/`, `icon.svg`, `dist/backend/` and `dist/ui/`. Built code only: no source, no
  `node_modules`, nothing for the person's machine to build. The icon the manifest names travels in
  it; the screenshots and README are published beside it as pinned store media, served to the page
  only by the host.
- **`.localix-install.json`**, written beside an installed copy: its source, version, sha256 and
  install time. A folder without it is the person's own mini app, which no marketplace updates or
  removes.

### Marketplaces and sources

A marketplace is a `mini-app-marketplace.json` index of archives, in the shape of a Claude Code
`marketplace.json` with `apps` where Claude Code has `plugins`
([the format](../extending/mini-app-marketplace.md)). Localix hosts none: the Localix marketplace
publishes its own with each of its releases (`releases/latest/download/mini-app-marketplace.json`),
and any author can publish theirs. An app is `<app>@<marketplace>`, and a marketplace's name is
unique on one computer (`localix` and `localix-community` are Localix's own). Each entry names its
publisher, the marketplace's `owner`, and whether it is **verified**, which only a source Localix
vouches for can say:

```json
{
  "schema": 3,
  "name": "localix",
  "owner": { "name": "Localix" },
  "published": "2026-10-30T12:00:00.000Z",
  "signingKeys": ["bwCq5MPyZb+OxOHQnaBtzi9GmXBvu1U6WnGeyEPhdXg="],
  "apps": [
    {
      "name": "weather",
      "displayName": "Weather",
      "version": "0.3.0",
      "apiVersion": 3,
      "category": "utilities",
      "description": "Forecasts and alerts.",
      "source": {
        "source": "archive",
        "url": "weather-0.3.0-3fa1c2d4e5b6.tar.gz",
        "bytes": 182340,
        "sha256": "…"
      }
    }
  ]
}
```

| Source                | What it is                                                                       | Updates                     |
| --------------------- | -------------------------------------------------------------------------------- | --------------------------- |
| HTTPS marketplace     | `mini-app-marketplace.json` and archives; the Localix marketplace's is a default | by version, if it is signed |
| GitHub repository     | `owner/repo`: its latest release's `mini-app-marketplace.json`                   | by version, if it is signed |
| Local marketplace dir | `mini-app-marketplace.json` and archives on disk, read as `file://`              | by version, if it is signed |
| Linked app            | an entry that names another marketplace; read, signed and updated from there     | from that marketplace       |
| Local package         | one built package, installed by the authoring plugin (`install-local`)           | by installing it again      |

The core builds no mini app: every marketplace ships built archives, and a local package is built by
the authoring plugin before it is installed. The Localix marketplace's curation (`featured`,
`installByDefault`, `suggestFor`, `collections`) reaches the Store only from a marketplace Localix
vouches for; a marketplace may also take an app back with `revoked`, and the Localix marketplace may
block an archive by its sha256 (`blockedArchives`). A revoked installed copy does not load.

### Releasing, installing, updating

1. **Release.** The author raises `version`; packing (the authoring plugin's `mini-app pack`, or a
   release workflow) builds the archive and writes its marketplace entry. The same version with
   other content is refused by its sha256.
2. **Choose.** The [Store](../features/store.md) is its own workspace tab. The mini apps provider
   (`store-provider.ts`) serves the marketplaces' offers through the Store's port, next to the
   plugins' (`features/claude-plugins`); a card opens the app's page with its screenshots, README,
   contents, plan and versions. Install and update reuse the local models' pinned download
   (`lib/pinned-download.ts`).
3. **Install.** One queue downloads each archive with progress (resumable, size-capped, verified
   against the marketplace's sha256 before anything is unpacked), unpacks it beside the installed
   copy and swaps it in with one rename. A failed install leaves the previous build.
4. **Update.** A minute after start and every six hours the marketplaces are re-read, and a newer
   version with a compatible `apiVersion` is installed for every app a signed marketplace put there,
   unless the person switched its auto-update off (`auto-update.ts`, a `mini-app.updates` notice);
   an incompatible one says Localix needs updating. An installed app built for an API this Localix
   no longer runs (`OLDEST_RUNNABLE_API` in `loadable.ts`) is **outdated**: none of its code loads,
   its screen is not mounted and it raises no error; at start `outdated.ts` installs its
   marketplace's build for this Localix at once, and tries again until that build is published. A
   build for such an older API is never installed or taken as an update, and the apps installed by
   default wait for the builds for this Localix (`recommended.ts`). An app from an unsigned
   marketplace is offered its update and takes it on the person's Update. A failed download or
   archive leaves the previous build. An update never touches the app's data folder. A marketplace
   is **signed** when one signature in `mini-app-marketplace.json.sig` holds for a key Localix keeps
   for it (`packages/mini-app-sdk/src/marketplace/signature.ts`, judged by `marketplace-trust.ts`):
   pinned in code for the Localix marketplace and Localix Community (`signingKeys` in
   `LOCALIX_MARKETPLACE` and `LOCALIX_COMMUNITY`), kept from the first signed read for one the
   person added. Kept keys live in `mini_app_marketplace_trust`, added marketplaces in
   `mini_app_marketplaces`. A signed release names the keys of the next one (`signingKeys`) and a
   release older than one already read is refused (`published`). A marketplace signed with another
   key, or no longer signed, is a **mismatch**: nothing installs or updates from it, and the Store
   says why. A revocation (`revocations.ts`, `revocation-file.ts`) stops an installed copy.
5. **Trust.** Installing from the store is the person's yes to run the app. An unverified publisher
   is named in the row, and its install asks again first.
6. **Create.** The authoring plugin forks its own template into a folder of the person's, builds the
   package, and `POST /rpc/mini-apps/install-local` validates it and copies it into
   `~/.localix/mini-apps/<name>/` with a local install record: the person's own app, updated by no
   marketplace and never installed over a marketplace's app.

## Migration

None: mini apps start clean. Their settings, secrets and data live under `mini-app-option.`,
`mini-app:` rules and `mini-apps-data/`.

## Status

| Phase | Change                                                                                                                                             | State     |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| 0     | This contract; Workflows removed.                                                                                                                  | Done      |
| 1     | `mini-app.json` (now `.localix-mini-app/mini-app.json`) and `guide.md`; the first-party mini apps converted; no `.claude-plugin/` in a mini app.   | Done      |
| 2     | `features/mini-apps` split from the plugin feature; the composed manifest and legacy layout removed.                                               | Done      |
| 3     | Separate storage, records, routes, settings and model-facing names; the start-up migration.                                                        | Done      |
| 4     | Release archives, `mini-app-marketplace.json`, the install and update queue, the picker.                                                           | Done      |
| 5     | Localix's own mini apps and plugins leave for the Localix marketplace; the core ships none and hosts no marketplace.                               | Docs done |
| 6     | Plugins are Claude Code's: the plugin kit and its runtime are removed, and Localix drives the `claude plugin` command (`features/claude-plugins`). | Done      |
