# Start your first chat

This walkthrough opens a project, starts a chat with the agent you already use, runs one bounded
request, and shows where to look at the result.

## Terminology

| Term     | Meaning here                                                                  |
| -------- | ----------------------------------------------------------------------------- |
| Project  | A folder you work in. Tabs, terminals and mini app data belong to one.        |
| localixd | The daemon that runs your agent for the chat; installed apart from Localix.   |
| Agent    | Claude Code, Codex, or any agent that speaks the Agent Client Protocol (ACP). |

## What you can do

| Action           | Mechanism                                                                | Boundary                                                    |
| ---------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------- |
| Open a folder    | **Add project…** in the project menu at the top, then pick a folder      | The folder is not copied or isolated.                       |
| Start a chat     | **New chat**, or open a chat tab                                         | It starts your agent in the project's folder.               |
| Give it context  | Keep a file open in the editor and select lines in it                    | The composer receives the open file and the selected lines. |
| Inspect a change | The chat shows what the agent did; open the file or a diff in the editor | What the agent may do is your agent's own setting.          |

## How it works

1. [Install and launch Localix](installation.md), and install `localixd` and the agent you use
   (Claude Code or Codex). If the chat says the daemon is missing, see
   [Troubleshooting](troubleshooting.md).
2. Open the project menu at the top, choose **Add project…**, and pick a disposable repository, or
   confirm that `git status` is clean before using a mutating example.
3. Start a chat. Your agent starts in that folder.
4. Send a request with a small, visible outcome. For example: _“Add one sentence to the installation
   section in `README.md`, then show me the diff.”_
5. Read the chat as your agent works. Open the changed file in the editor, and use the
   [workspace guide](../features/workspace.md) for the editor, terminals, previews and diffs.

The agent also gets the tools of your mini apps through an MCP server Localix serves. See
[Mini apps](../features/mini-apps.md), and [Projects and chat](../features/sessions-and-projects.md)
for what the chat is given.

## Limits

- A project records a folder. Chats in the same project can act on the same files.
- Localix does not isolate your agent from the filesystem or the network; its own permission setting
  is the boundary.
- Your agent sends data to its own provider. Review [Localix data flow](privacy.md) before using
  sensitive material.

## Related guides

- [Workspace](../features/workspace.md)
- [Projects and chat](../features/sessions-and-projects.md)
- [Troubleshooting](troubleshooting.md)

## Source of truth

- [localixd host](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/localixd/host.ts)
- [Projects](https://github.com/localixai/localix-studio/tree/main/apps/api/src/features/projects)
- [Chat pane](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/chat/ui/ChatPane.tsx)
