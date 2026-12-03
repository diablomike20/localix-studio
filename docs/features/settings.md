# Settings

Settings opens as a workspace pane. Every section shares the same layout at any pane width: a search
field above a scrollable strip of section tabs, and the section's page below them. Application
search finds individual controls across sections and opens the owning group, including advanced
controls. The sections are Preferences, Editor, Shortcuts, Project and System.

![Settings in a split beside a conversation: the section picker and the search field side by side, one strip of the same height](../assets/screenshots/settings/section-picker--2026-12-03.png)

## Settings map

| Group       | Section                     | Controls and destinations                                                                            | Applies to                                                                          |
| ----------- | --------------------------- | ---------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Personal    | Preferences → Appearance    | Theme, window transparency, interface font, code font, font size, live code preview                  | Theme and transparency stay on this device; fonts use synchronized UI settings      |
| Personal    | Preferences → Recent views  | Recent views: collapsed, expanded, hidden                                                            | This browser or desktop webview                                                     |
| Personal    | Preferences → Notifications | Interruption condition, waiting count or Windows taskbar indicator; terminal protocol under Advanced | This browser or desktop webview; app icon indicators require desktop support        |
| Personal    | Editor → Editing            | Auto save, preview tabs                                                                              | Stay local to this device                                                           |
| Personal    | Editor → On save            | Format, trim trailing whitespace, insert final newline                                               | Synchronized save policy for all projects                                           |
| Personal    | Editor → Code display       | Git scrollbar markers, bracket colors, word wrap, render whitespace                                  | Markers and bracket colors are synchronized; wrap and whitespace display stay local |
| Personal    | Editor → Annotations        | Inline Git blame, inlay hints                                                                        | Git blame is synchronized; inlay hints stay local                                   |
| Personal    | Shortcuts                   | Base keymap, command search, editable chords, conflicts, reset                                       | Keyboard commands; interaction keys are reference-only                              |
| Workspace   | Project                     | Project selector, display name, delete                                                               | The selected project                                                                |
| Application | System → Updates            | Check for an update now, restart into one that is ready (desktop app)                                | This installation                                                                   |
| Application | System → Command line       | Install or remove the `localix` command that opens projects and files from a terminal                | This device                                                                         |

Choose an editor-style preset in **Shortcuts → Base keymap**. The
[keymap inventory](keyboard-shortcuts.md) lists compatible commands, platform differences, and
source references for all 17 choices.

The model, the permissions and the tools are your agent's, set in the agent itself. Localix keeps no
settings for them; it only runs the chat that talks to your agent through localixd.

## Project

The **Project** tab shows one project at a time, chosen with the picker in the page header. Its
title is the project's name and its description the working directory. **Display name** renames the
project and saves when you leave the field. **Delete project** hides it: its conversations and files
stay, and opening the same directory brings it back. The default project, where chats you start
without a project live, can be renamed but not deleted.

## Plugins and mini apps

Plugins and mini apps are managed in the [Store](store.md), not in Settings: browse its shelves, see
what you have under **Installed**, and add catalogs under **Sources**. See [Mini apps](mini-apps.md)
and [Install Claude Code plugins](../extending/claude-code-plugins.md). Credentials live in the
[Vault](secrets.md).

**Window transparency** sets how much of the desktop shows through the workspace: Off, Low, Standard
or High. Off makes the window opaque, and menus and dialogs keep their frosted glass at every level.
The operating system's Reduce transparency setting makes the window opaque whatever level is chosen.
On macOS the desktop shows through the native window material; in a browser and on Windows and Linux
it is a painted backdrop.

## Saving and states

Synchronized UI preferences belong to the current API user profile. The app first reads a
best-effort browser cache, then the authoritative server profile. Changes made before the first
successful read wait to save; an existing server settings envelope can replace those unsynchronized
edits. Later profile reads preserve this window's pending edits while adopting committed peer keys.

Ordinary switches and selectors update the visible local value immediately. Profile writes debounce
for 800 ms and run in order; failures retain pending edits and retry after one second, doubling up
to 30 seconds while the app remains running. A visible change is not proof of a completed server
save. Saves merge top-level fields; simultaneous changes to a nested value such as the whole
keybindings map can still replace one another.

Local preferences stay in the browser or desktop webview. The project's display name saves on blur.
A running save reports its activity and locks its actions, and errors show beside the relevant field
or action.

## Source of truth

- [Section order and groups](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/settings/model/settingsNavigation.ts)
- [Search catalog](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/settings-index/settingsIndex.ts)
- [Shared workspace layout](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/settings/ui/SettingsWorkspace.tsx)
- [Shared section geometry](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/settings/ui/SettingsScaffold.tsx)
- [Project tab](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/settings/ui/ProjectsSettings.tsx)
- [System tab](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/settings/ui/SystemSettings.tsx)
- [Settings synchronization](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/user-settings/settingsStore.ts)
- [Initial server precedence](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/user-settings/settingsSyncBarrier.ts)
- [Peer refresh and pending edits](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/user-settings/settingsSyncResult.ts)
- [Profile patch boundaries](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/user/service.ts)
- [Profile contract](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/user/contracts.ts)
