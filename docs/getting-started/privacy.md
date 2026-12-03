# Understand Localix data flow

Localix keeps its API, database, workspace tools, and product state on the machine where it runs.
Studio sends no model requests of its own: the chat talks to `localixd`, which runs your own agent
(Claude Code, Codex, or any ACP agent), and that agent sends what it sends to its provider. Store
catalogs, remote extensions, Git remotes, and desktop update checks can also reach external
services.

## Terminology

| Term        | Meaning here                                                           |
| ----------- | ---------------------------------------------------------------------- |
| Local state | Data persisted by Localix on the machine running its API or UI.        |
| Harness     | Your own coding agent, started by `localixd`; its provider is its own. |
| Plugin      | An installed Claude Code plugin: skills, commands, hooks, servers.     |
| Mini app    | An installed Localix app with screens, a native backend and tools.     |
| Source      | A catalog the Store reads to list mini apps and plugins.               |

## What you can do

| Control                                | Effect                                                   | Boundary                                                                                                   |
| -------------------------------------- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| Choose your agent and its provider     | Selects the service that receives model requests.        | Done in the agent itself; the provider controls its own retention, training, and account policies.         |
| Disable a plugin or mini app           | Removes that extension from what the workspace offers.   | Enabled mini app backends run as trusted in-process code; plugin hooks and servers run as local processes. |
| Use a secret reference where supported | Resolves a vault value at the consuming server boundary. | The reference can remain in configuration; support depends on that consumer.                               |

The repository declares no first-party remote analytics or crash-reporting SDK in its checked
package manifests. That narrow claim does not mean Localix has no outbound traffic.

## How it works

### Outbound boundaries

| Mechanism                | Trigger                                                     | Data sent                                                                                              | Boundary                                                                                                                      |
| ------------------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Your agent's requests    | You send a message in the chat.                             | What your agent decides to send to its provider.                                                       | Outside Studio: `localixd` and the agent own it. Studio hands them your message, the files you attach and the project folder. |
| Store sources            | You open the Store or add a source.                         | A request for the source's catalog and, on **Get**, the package.                                       | The Localix marketplace and Localix Community are the default sources; a source you add is read from its address.             |
| Claude Code plugins      | You install, update or enable a plugin.                     | The `claude plugin` command runs on your machine and contacts the plugin's marketplace.                | Destinations depend on the plugin and on Claude Code.                                                                         |
| Plugins and mini apps    | You enable and invoke a network-capable plugin or mini app. | Protocol messages, hook event payloads, configured credentials, and plugin- or mini-app-selected data. | Destinations and payloads depend on configuration and on plugin or mini app code.                                             |
| Git remotes and commands | You push, pull, or run a network command in a terminal.     | The request, command, or credential that action needs.                                                 | Localix has no central outbound-domain allowlist.                                                                             |
| Desktop updater          | A packaged desktop build exposes the updater bridge.        | A request for the configured update manifest. A bundle downloads only after an install action.         | The first check runs after 3 seconds and repeats every 30 minutes; ordinary local builds do not publish updater artifacts.    |

**Settings → System → Updates** sends the same manifest request on demand and shows the running
version. A check that cannot reach the manifest reports no newer version rather than an error.

The desktop UI also calls the Localix API over loopback. Those requests cross a process boundary but
remain on the same machine unless you deliberately expose or proxy the API.

### Local API access

The API defaults to loopback and has no request authentication. `x-user-id` is a self-asserted data
scope; omission or a blank value uses the configured default user. Ownership checks use that
resolved identity, so the header is not a trusted multi-user login boundary.

Host and browser-origin checks restrict which pages can drive the API. Allowed page origins include
the packaged app, explicitly configured `LOCALIX_UI_ORIGINS`, and the API's own HTTP origin when it
serves the UI. Allowed Host names include loopback names and a configured concrete bind host. Other
local processes can still make requests without a browser origin; these checks are not process
authentication.

Keep the API on loopback or put authentication in front of it before exposing it to untrusted
network callers. The MCP server that carries mini app tools (`/mcp`) adds its own bearer token and
refuses a request that carries an `Origin` header; see
[Mini app tools over MCP](../features/mcp.md).

### Local storage

| Data                                                          | Default location                                                                     | Protection and scope                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Projects, mini app and plugin state, and configuration        | `~/.localix/localix.db`                                                              | Most SQLite rows are plaintext; Vault value payloads are encrypted. Plugin and mini app settings can contain credentials or environment tokens; use supported secret references. The database, WAL, and SHM files receive owner-only permissions on a best-effort basis. |
| Documents, tables, media, and other row-backed blobs          | Beside the configured database                                                       | Changing `LOCALIX_DB_FILE` moves this database-adjacent storage.                                                                                                                                                                                                         |
| Vault metadata and encrypted credential versions              | The configured SQLite database                                                       | Item metadata is readable; primary values use AES-256-GCM in version rows. The key is stored separately.                                                                                                                                                                 |
| Vault master key                                              | `~/.localix/vault/.masterkey`                                                        | A 32-byte key, requested with owner-only file permissions. Preserve it with database backups; the database alone cannot decrypt Vault versions.                                                                                                                          |
| Plugin and mini app state, temporary files, and runtime state | Subdirectories under `~/.localix`                                                    | Format and sensitivity depend on the feature that wrote the file.                                                                                                                                                                                                        |
| UI preferences and recent selections                          | Browser `localStorage` and `sessionStorage`                                          | Stored in the desktop webview or browser profile, outside SQLite.                                                                                                                                                                                                        |
| Desktop shell state: window zoom, theme, WebCrypto master key | The app config directory (`~/Library/Application Support/ai.localix.tauri` on macOS) | On macOS 15+, the shell supplies a 16-byte WebCrypto wrapping key from `webcrypto-master-key` when initialization succeeds. Failure falls back to WebKit's keychain path.                                                                                                |
| API and desktop boot logs                                     | Beside the database and in the operating-system temporary directory                  | Logs can contain diagnostics; the API log file is created with owner-only permissions.                                                                                                                                                                                   |

Your conversations with your agent are kept by `localixd` and the agent, not in Studio's database;
Studio keeps only which chat each page shows and which sessions are open, in a file beside its
database.

Project files stay in the directories you select. Generated artifacts create additional files;
opening a project does not copy it into the database.

## Configuration

| Setting              | Effect                                                   | Boundary                                                     |
| -------------------- | -------------------------------------------------------- | ------------------------------------------------------------ |
| `LOCALIX_DB_FILE`    | Changes the SQLite file and database-adjacent blob root. | It does not move the vault or other machine-level state.     |
| `LOCALIX_DAEMON_LOG` | Changes the API runtime log path.                        | The destination can contain startup and runtime diagnostics. |

Use the [secrets guide](../features/secrets.md) for vault references and rotation.

## Limits

- Local storage is not the same as operating-system isolation. The database and file-backed keys are
  accessible to processes with sufficient local account privileges; system keychain access depends
  on the operating system's checks.
- On macOS 13 and 14 WebKit keeps the browser's WebCrypto master key in the login keychain. Release
  signing is intended to avoid repeated prompts; development builds or shell-key fallback can still
  use the keychain and prompt.
- Vault encryption protects stored values from casual plaintext inspection. It cannot protect a
  value after an enabled consumer resolves and sends it.
- The SQLite database, Vault metadata, and most product configuration are not encrypted by Localix.
- Mini app backend code is trusted native code in the API process. Localix does not centrally
  inspect or constrain every destination it can contact.
- Your agent's provider, plugin, mini app, Git, and package-registry retention is outside Localix.
- Back up the database and `vault/.masterkey` together to preserve encrypted Vault values. Changing
  `LOCALIX_DB_FILE` relocates the encrypted versions with the database, but does not move that key.
- Removing the application does not promise removal of the database, vault, browser preferences,
  launcher, or logs. Back up related state together before any destructive reset.

## Related guides

- [Secrets](../features/secrets.md)
- [Mini app tools over MCP](../features/mcp.md)
- [Build a mini app](../extending/mini-apps.md)

## Source of truth

- [Home and database paths](https://github.com/localixai/localix-studio/blob/main/apps/api/src/lib/env.ts)
- [Host and browser-origin checks](https://github.com/localixai/localix-studio/blob/main/apps/api/src/lib/local-origin-guard.ts)
- [Self-asserted request identity](https://github.com/localixai/localix-studio/blob/main/apps/api/src/lib/request-identity.ts)
- [SQLite permissions and adjacent storage](https://github.com/localixai/localix-studio/blob/main/apps/api/src/db/connection.ts)
- [Vault database and key ownership](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/secrets/store.ts)
- [Vault version persistence](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/secrets/store-internals.ts)
- [Vault cipher](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/secrets/cipher.ts)
- [Vault master key](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/secrets/master-key.ts)
- [Browser WebCrypto master key](https://github.com/localixai/localix-studio/blob/main/apps/desktop-tauri/src-tauri/src/webcrypto_key.rs)
- [Desktop shell preferences](https://github.com/localixai/localix-studio/blob/main/apps/desktop-tauri/src-tauri/src/prefs.rs)
- [Native mini app trust boundary](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mini-apps/native.ts)
- [API log location](https://github.com/localixai/localix-studio/blob/main/apps/api/src/index.ts)
- [Desktop update cadence](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/hooks/useDesktopUpdate.ts)
- [Updater endpoint and bundle configuration](https://github.com/localixai/localix-studio/blob/main/apps/desktop-tauri/src-tauri/tauri.conf.json)
