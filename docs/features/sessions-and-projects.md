# Work in projects and chat with your agent

A project is a folder you work in. Everything in the workbench belongs to one: its tabs, files,
terminals, language servers, previews, notifications and the data of its mini apps. The chat is the
shared Localix Code chat, and it talks to your own agent (Claude Code, Codex, or any agent that
speaks the Agent Client Protocol) through the daemon `localixd`. Localix keeps no agent of its own.

**Navigation boundary:** the address names the project, `/project/<id>` and the section after it.
Each project keeps its own tabs.

## What you can do

| Goal                  | Action                                                              | Boundary                                                                       |
| --------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Add a project         | **Add project…** in the project menu at the top, then pick a folder | The folder is the project's identity, so a name can change freely              |
| Switch project        | Use the project menu, or press **⌘⌥P** (**Ctrl+Alt+P**)             | Each project keeps its own tabs; the last one used opens next time             |
| Start a chat          | **New chat**, or open a chat tab                                    | It starts in the project's folder; each chat tab is its own agent conversation |
| Give the chat context | Keep a file open in the editor; select lines in it                  | The composer receives the open file and the selected lines                     |
| Rename a project      | **Settings → Project**                                              | The folder does not change                                                     |
| Remove a project      | **Settings → Project → Delete project**                             | It is hidden, not erased; opening the same folder again brings it back         |

## The chat

The chat is the same one Localix Code uses: it lists your conversations, shows your agent's replies,
tool calls, permission questions and plans, and takes your messages. What your agent may do, and
when it asks you first, is your agent's own setting. Localix adds three things to it:

- **The project's folder.** A new chat starts in it, so the agent works on that project's files.
- **The open file.** The editor's active file and its selected lines go to the composer, so you can
  say "this function" and mean it.
- **Actions in the window.** A file the agent names opens in the editor, a diff opens as an editor
  diff, text for a terminal goes to a terminal, and copy copies. A path outside every project does
  not open; Localix says so instead.

The agent also gets the tools of your enabled mini apps, which Localix serves to it as an MCP server
named `localix-studio`. The server starts with the app and is told to your agent when the chat
opens, so a chat opened before the app finished starting does not have the mini app tools until you
start a new one. See [Mini apps](mini-apps.md).

## The default project

A project is always there to work in: **Default**. It cannot be deleted, and renaming it does not
change which project it is. Open a real folder to keep your work somewhere you own.

## When a folder goes away

A project whose folder was moved, renamed, deleted or unplugged is removed from the list on the next
look, the same as **Delete project**. Nothing is erased: open the folder again, from wherever it is
now, and the project comes back.

## When your agent is not found

Localix looks for `localixd` in the `LOCALIXD_PATH` setting, then in every folder of your login
`PATH`, then in `~/.local/bin` and `~/.localixd/bin`. If it is not found, the chat shows that the
daemon is missing and offers **Retry**; nothing else in the workbench stops. Install `localixd`, or
point `LOCALIXD_PATH` at it, and retry.

## Related guides

- [Use the workspace](workspace.md)
- [Mini apps](mini-apps.md)
- [Manage notifications](notifications.md)
- [Keyboard shortcuts](keyboard-shortcuts.md)

## Source of truth

- [localixd host](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/localixd/host.ts)
- [Finding the daemon](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/localixd/daemon/find-binary.ts)
- [Chat commands in the window](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/chat/model/commands.ts)
- [Projects](https://github.com/localixai/localix-studio/tree/main/apps/api/src/features/projects)
