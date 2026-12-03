# Understand Localix

Localix is an open source **ADE** (Agentic Development Environment): a workspace where you and your
own coding agent share a project's chat, an editor, terminals, a browser and previews. Localix runs
no agent of its own. The chat talks, through the daemon `localixd`, to the agent you already use:
Claude Code, Codex, or any agent that speaks the Agent Client Protocol. Mini apps, from the
[Localix marketplace](https://github.com/localixai/localix-marketplace) or your own, add workbenches
and tools to the same app, and Claude Code plugins install into your Claude Code from the Store.

## What you can do

| Work                             | Mechanism                                                                                          | Guide                                                      |
| -------------------------------- | -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| Chat with your own agent         | The shared chat starts your agent in the project's folder and sends it the open file and selection | [Projects and chat](../features/sessions-and-projects.md)  |
| Edit, run, and inspect a project | Open files, run PTY terminals, inspect diffs, and keep previews and a Browser beside the chat      | [Workspace](../features/workspace.md)                      |
| Keep several projects open       | Tabs, terminals, previews and notifications belong to a project; the address names it              | [Projects and chat](../features/sessions-and-projects.md)  |
| Point at a UI defect             | Attach rendered element context and available source locations from a supported Localix preview    | [Visual Feedback](../features/visual-feedback.md)          |
| Add a workbench or a tool        | Install a mini app from the Store; its tools reach your agent through an MCP server Localix serves | [Mini apps](../features/mini-apps.md)                      |
| Add a plugin to your Claude Code | Install it from the Store; Localix runs `claude plugin` for you                                    | [Claude Code plugins](../extending/claude-code-plugins.md) |

### Terms used in this guide

| Term                                | Meaning                                                                                         |
| ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| **Agentic Development Environment** | The Localix category: connected development surfaces, your agent, and extensible workbenches    |
| **Project**                         | A folder you work in; the tabs, terminals, previews and mini app data of a window belong to one |
| **localixd**                        | The daemon on your machine that runs your agent and puts it behind one protocol                 |
| **Workbench**                       | A mini-app-contributed product surface and its matching domain capabilities                     |

## How it works

The desktop shell starts a local API process. The workspace renders project-scoped chat, files,
terminals, diffs, previews and contributed workbench views against it. The chat is the same one
Localix Code uses: it talks to `localixd`, which starts your agent in the project's folder and
reports what it does. What the agent may do, and when it asks you, is your agent's own setting.

Localix serves the tools of your enabled mini apps to the agent as an MCP server named
`localix-studio`, so a mini app can give the agent a tool without the agent being Localix's. A mini
app can also ask the agent a question, or wake the chat open in its project.

Mini app discovery follows the current project.

## Configuration

| Decision  | Effect                                                                   | Owning guide                                               |
| --------- | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Project   | Sets the folder a chat starts in and the scope of tabs and terminals     | [Projects and chat](../features/sessions-and-projects.md)  |
| Mini apps | Adds or removes project-scoped tools, commands, and workbench views      | [Mini apps](../features/mini-apps.md)                      |
| Plugins   | Installs a Claude Code plugin into your Claude Code, at a scope you pick | [Claude Code plugins](../extending/claude-code-plugins.md) |

## Limits

- Localix is in beta. Expect rough edges, and breaking changes between releases until 1.0.
- Localix needs `localixd` and an agent on this computer for the chat; the rest of the workbench
  works without them. Localix supplies no hosted model.
- Plugins need Claude Code installed: Localix runs its `claude plugin` command and writes none of
  its files.
- Visual Feedback requires a supported Localix preview with a connected or injectable probe. Source
  locations depend on available mapping; arbitrary browser tabs and desktop windows are not capture
  targets.
- Localix ships no mini app and no plugin: every other workbench is your choice in the Store.
- Checked package manifests currently declare no first-party analytics or crash-reporting SDK. Your
  agent, plugins, mini apps, MCP servers, fetched URLs, and update checks can still make outbound
  requests; see [Privacy](privacy.md).

## Related guides

- [Install or run Localix](installation.md)
- [Your first session](first-session.md)
- [Troubleshooting](troubleshooting.md)

## Source of truth

- [Desktop API process](https://github.com/localixai/localix-studio/blob/main/apps/desktop-tauri/src-tauri/src/sidecar.rs)
- [localixd host](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/localixd/host.ts)
- [Workspace pane registry](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/widgets/editor-grid/ui/registry.tsx)
- [The Localix marketplace's mini apps](https://github.com/localixai/localix-marketplace/tree/main/mini-apps)
- [Claude Code plugin commands](https://github.com/localixai/localix-studio/tree/main/apps/api/src/features/claude-plugins)
- [UI and agent mini app policy](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mini-apps/service.ts)
- [Visual Feedback capture](https://github.com/localixai/localix-studio/blob/main/packages/visual-feedback/src/probe/capture.ts)
