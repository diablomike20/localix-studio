# Diagnose Localix

This guide isolates failures across the desktop shell, the local API, the chat's connection to your
agent, plugins, and mini app workbenches. Use it to find the failing boundary before you change a
setting or a project.

## What you can do

| Symptom                               | First check                                                                | Owning guide                                               |
| ------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Source build does not open            | Read the first error from `bun run dev`                                    | [Installation](installation.md)                            |
| The chat says the daemon is missing   | Install `localixd`, or point `LOCALIXD_PATH` at it, then choose **Retry**  | [Projects and chat](../features/sessions-and-projects.md)  |
| The agent has no mini app tools       | Start a new chat: the tools are told to a chat when it opens               | [Mini apps](../features/mini-apps.md)                      |
| A plugin will not install             | Check that Claude Code is installed, then read the message the Store shows | [Claude Code plugins](../extending/claude-code-plugins.md) |
| A workbench is absent                 | Check its state in **the Store (Mini apps)**                               | [Mini apps](../features/mini-apps.md)                      |
| A workbench cannot reach a dependency | Test the daemon, cluster, database, or network independently               | The mini app's own guide                                   |

### Terms used in this guide

| Term              | Meaning                                                                        |
| ----------------- | ------------------------------------------------------------------------------ |
| **Desktop shell** | The native application process that owns the window and the packaged API child |
| **Local API**     | The backend process that serves the app, the mini apps and the MCP server      |
| **localixd**      | The daemon that runs your agent for the chat; installed apart from Localix     |
| **Workbench**     | A workspace surface for files, data, or tools; some are supplied by mini apps  |

## How it works

### The source build does not open

Install the locked workspace dependencies, then start the complete development process from the
repository root:

```bash
bun install --frozen-lockfile
bun run dev
```

The launcher checks for a live process registered against the selected database, then probes both
IPv4 and IPv6 loopback addresses for frontend/API port conflicts. A database-ownership error names a
PID; a port error names the port and address. Identify the listener, close the Localix or dev
process you intended to stop, then retry. A non-responsive but live registered process still blocks
that database's development launch.

A built app run from inside Documents, Desktop or Downloads (a checkout's `target/` folder, for
example) needs macOS folder access before its local API can read its own files. Until that prompt is
answered the API cannot start, and the app reports that it "never got to run its code". Allow the
access, or move the app to Applications. A locally built app is signed per build, so macOS may ask
again after a rebuild. Review denied access in macOS privacy settings; a release build does not
guarantee that permissions can never be requested again. See
[Apple's file-access policy](https://support.apple.com/guide/security/controlling-app-access-to-files-secddd1d86a6/web).

### The chat cannot reach your agent

The chat starts your agent through `localixd`. Localix looks for it in the `LOCALIXD_PATH` setting,
then in every folder of your login `PATH`, then in `~/.local/bin` and `~/.localixd/bin`. When it is
not found the chat says so and offers **Retry**; the rest of the workbench keeps working. Install
the daemon, or set `LOCALIXD_PATH`, and retry. If the daemon starts but no agent answers, run the
agent (Claude Code or Codex) in a terminal in the same folder to see its own error.

A chat that was already open when the API finished starting has no mini app tools: open a new chat.

### A plugin will not install

The Store runs `claude plugin` for you, so the message it shows is Claude Code's. "Claude Code is
not installed" means the `claude` command was not found. A command that takes more than 180 seconds
is stopped. Run the same command in a terminal to see more.

### A workbench is missing or disconnected

Open **the Store (Mini apps)** in the intended project and check that the mini app is installed and
on. An inactive mini app contributes neither its workbench views nor its agent tools.

For a visible workbench that cannot connect, test its external dependency separately (a Docker
daemon, a cluster, a database host) and read the mini app's own guide. Localix ships none of these
workbenches; the ones from the Localix marketplace document themselves in that repository.

### Read the logs of one launch

The desktop shell and interface reports write JSON lines to `~/.localix/logs/desktop.log`; the API
writes to `logs/api.log` beside the active database, normally `~/.localix/logs/api.log`.
`LOCALIX_DAEMON_LOG` overrides the API destination. The normal source-development database therefore
uses `.data/dev/logs/api.log`, while desktop logs still use the user-home directory. Processes
launched by the desktop share its launch ID. Standalone development API entries can have no launch
ID. Each log keeps one rotated generation (`.old`). Desktop rotation checks a 2 MiB threshold while
writing; API rotation checks an 8 MiB threshold only at process startup, so a long-running API can
exceed it. Rotation is best-effort, and older retained generations are replaced.

From a source checkout, use these commands:

```bash
bun run logs
bun run logs --launches
bun run logs --all --source api --level warn
bun run logs --dir .data/dev/logs --all --source api
bun run logs --startup --last 15
```

The default selects the latest recorded launch; `--all` includes entries without a launch ID.
`--launch <id>` selects a launch, `--source api,ui` selects sources, and `--level warn` includes
that severity and above. `--json` prints normalized timeline entries; it does not export the
original line unchanged. `--dir <folder>` reads a different log directory.

The startup report measures from the shell's `setup entered` event to the window, local service,
first paint, workspace, and mini apps. It omits launches without that start event and shows a dash
for missing milestones. `--last` limits displayed rows (default 15); median, 90th percentile, and
worst-case summaries still use all retained qualifying launches for each milestone. Startup and
launch-list reports use their own text format rather than `--json` output.

A slow launch alone does not identify the cause. Compare its milestone gaps and API events before
attributing it to an update, file scanning, database migration, or a dependency.

A slow start names its own cost in the API log. `startup.env_ready` gives the wait for the
login-shell environment and whether a cached snapshot answered it (`cache`). Maintenance that no
first request needs runs one job at a time after an initial delay and a quiet-event-loop check.
After the maximum wait, it proceeds even without a quiet period. Each job logs `startup.idle_tasks`
with its `task` name and `ms`.

### Report a reproducible failure

Record the Localix version or commit, operating system and architecture, smallest reproduction,
expected result, observed result, and the relevant sanitized diagnostic. Remove project paths,
credentials, private source, and database contents before sharing it.

Report suspected vulnerabilities through the private process in
[SECURITY.md](https://github.com/localixai/localix-studio/blob/main/SECURITY.md).

## Configuration

| Control                | Effect                                                          |
| ---------------------- | --------------------------------------------------------------- |
| `bun run dev`          | Starts the desktop development process from the repository root |
| `LOCALIX_DEV_UI_PORT`  | Overrides the development frontend port; default is `5050`      |
| `LOCALIX_DEV_API_PORT` | Overrides the development API port; default is `5051`           |
| `LOCALIXD_PATH`        | Names the `localixd` binary the chat starts                     |
| **the Store**          | Shows and changes the plugin and mini app state for a project   |

## Limits

- Localix cannot repair an unavailable daemon, an agent that is not logged in, an invalid
  kubeconfig, a database authorization failure, or a blocked network route.
- A plugin or mini app change does not replay an action that already failed. Retry it after the
  change.
- Logs and screenshots can contain project names, paths, prompts, or error text. Sanitize them
  before sharing.

## Related guides

- [Installation](installation.md)
- [Projects and chat](../features/sessions-and-projects.md)
- [Claude Code plugins](../extending/claude-code-plugins.md)
- [Privacy](privacy.md)

## Source of truth

- [Development startup and port checks](https://github.com/localixai/localix-studio/blob/main/scripts/dev-servers.mjs)
- [Log timeline CLI](https://github.com/localixai/localix-studio/blob/main/scripts/logs.mjs)
- [API log destination and rotation](https://github.com/localixai/localix-studio/blob/main/apps/api/src/lib/runtime-log-destination.ts)
- [Desktop logging](https://github.com/localixai/localix-studio/blob/main/apps/desktop-tauri/src-tauri/src/log.rs)
- [Idle task scheduler](https://github.com/localixai/localix-studio/blob/main/apps/api/src/lib/idle-tasks.ts)
- [Desktop API child](https://github.com/localixai/localix-studio/blob/main/apps/desktop-tauri/src-tauri/src/sidecar.rs)
- [Finding the daemon](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/localixd/daemon/find-binary.ts)
- [The plugin commands](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/claude-plugins/cli.ts)
