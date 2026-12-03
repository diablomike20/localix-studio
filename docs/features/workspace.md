# Use the workspace

The Localix workspace keeps files, Browser pages, terminals, diffs, and mini app views in a main
column on the left, with the chat on the right. Each column has its own tab strip. Resize the
divider to give the work you are using more space. Everything in it belongs to a project, the folder
you work in: switch project and the tabs, terminals, previews and notifications switch with it.

**Availability:** The grid is a desktop/web surface. Headless clients use the same backend without
this layout.

## Native workspace tabs on macOS

In the macOS desktop app, **Command+T** opens another complete workspace in the current window. Each
native tab keeps its own project, conversation, editor layout, and Browser strip while sharing one
API runtime. Editor and Browser tabs can move between native workspaces.

Use [Native workspace tabs](native-workspace-tabs.md) for drag destinations, window and tab closing,
restoration, and reserved shortcuts. Browser, Windows, and Linux clients use the editor grid.

## What you can do

The address names the project: `/project/<id>`, then the section. A first launch opens the project
you used last, else the Default project, else the first one in the list. The left rail holds
**Search**, a button for each mini app view you pinned, **Reset layout**, **Keep awake** and
**Settings**. The top bar holds **Terminal**, **Browser** and **Event Center**. **Reset layout**
asks first, then closes every tab and puts the panels back to their defaults.

| Outcome                         | Mechanism                                                                                                | Boundary                                               |
| ------------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Arrange work side by side       | Resize the main and chat columns; reorder tabs within their strips                                       | Mobile shows only the focused group at one time        |
| Keep a project's tabs together  | Tabs belong to the project they were opened in; the project menu or **⌘⌥P** switches                     | Settings and the Store are app-wide                    |
| Restore a working layout        | The grid saves its split tree, active group, and restorable tabs locally                                 | Ephemeral and non-restorable tabs are omitted          |
| Reuse an open surface           | Browser, Problems and Search reuse their tab in the project                                              | Another project gets its own copy                      |
| Chat about what you are editing | The active file and its selected lines go to the chat's composer                                         | Only the visible file tab publishes them               |
| Use terminal output directly    | Recognized file links open the editor; URLs, command marks, quick fixes, and workflows remain actionable | Parsing and shell integration are capability-dependent |
| Open workbench views            | Enabled mini apps register file editors and workspace item types                                         | Disabled or unavailable contributions do not render    |

## How it works

### Groups and placement

The main column holds files, diffs, terminals, previews, Browser, search, settings, and full mini
app views as tabs. The chat and problems share the right column. A column fills the workspace when
the other has no tabs for the project.

Drag a tab within its strip to reorder it. The divider resizes the two columns; double-click it to
give both equal space. **Arrange panels** restores the default column proportions while keeping open
tabs. Maximizing a panel temporarily hides the other column; restoring it brings the layout back.

Every group has a small panel button at the right end of its tab strip, level with the tabs. It
maximizes the group, whatever tab it shows, and restores the layout, the same as `Cmd/Ctrl+J`. With
a single group there is nothing to maximize over, so the button stays in place but is disabled.

**New chat** adds another chat tab beside the open ones; each tab is its own conversation with your
agent, started in the project's folder. See [Projects and chat](sessions-and-projects.md).

### Project scope and restoration

A tab is stamped with its project when it opens, and a tab that names no project is refused. Only
app-level tabs (Settings, the Store, and mini app views registered as global) belong to none and
stay available in every project. A saved layout drops a project tab that names no project.

The grid writes restorable items and layout state to browser storage. Chat, files, previews,
terminals, settings, and several global views opt into restoration. A terminal tab reattaches to its
backend PTY by id; it never creates a replacement silently.

When a command finishes, its terminal retains its output for one minute, including successful
commands and failed shells. The input is disabled, while scrolling, finding and copying remain
available. The terminal closes after that minute and leaves the reopen history. A normal shell exit
(`exit` or Ctrl+D with code 0) closes its tab immediately.

Right-click the exited terminal's tab and choose **Restart terminal** to start the same program
again, or a fresh shell for an interactive terminal, using the original launch directory. Restart
keeps the old output available until the replacement starts. A failed restart preserves the output
for another minute. Use the tab's close action to dismiss it earlier.

A workspace-wide check marks missing processes as unavailable, starting their one-minute retention
period. Connection failures trigger reconnection attempts and do not prove that the process has
exited. Finished tabs can be reopened from the tab history during their retention period. Final
output is kept in a bounded in-memory cache while the app is open, with a short-lived server archive
for reattachment. It is not saved to browser storage and may be unavailable after reload or cache
eviction.

Recently used project scopes and tabs can remain mounted but hidden for faster switching. The
keep-alive lists are bounded; an older surface can remount when you return to it.

### Surface ownership

The grid arranges surfaces; the owning feature controls their behavior. The editor delegates
language actions to [LSP integration](lsp.md). Preview supplies the browser surface, while
[Visual Feedback](visual-feedback.md) owns source-mapped selection. Enabled mini apps can contribute
workbench tabs or choose a file editor for matching files.

Terminals are PTY processes managed by the API and streamed into terminal tabs. Every terminal
belongs to a project and starts in its folder; the API refuses a terminal that names no project, so
no pane runs unbound in the home directory.

### The browser

Each project has a Browser work item and page strip. A tab shows a web page, the history list, or a
new tab waiting for an address. Browsing history is shared across projects: an entry opens in the
project you open it from.

| Control         | What it does                                                                       | Boundary                                                  |
| --------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------- |
| New tab         | Opens a tab with its address field focused, above the pages visited most recently. | Eight recent pages; **All history** opens the rest.       |
| History         | Opens one History tab: pages grouped by day, searchable, removable one by one.     | Keeps the 150 most recent pages, in this app only.        |
| Address field   | Loads a web address, a local host and port, a relative route, or a Google search.  | Idle it shows a readable address; editing, the exact URL. |
| Tab strip       | Drag a tab to reorder it; right-click for reload, pin, and close actions.          | The right-click menu is part of the desktop app.          |
| Browser toolbar | Reload, back and forward, frame size, dev-server ports, and the system browser.    | Back and forward follow a native page's own history.      |

In the desktop app an external site opens as a native system WebView, which looks and behaves like
the platform browser. A local dev server opens framed, which is what lets
[Visual Feedback](visual-feedback.md) reach into it. A page that cannot be opened is reported in the
Event Center rather than over the page.

Native pages follow the visible bounds of their pane and step aside for app overlays and tab drags.
Switching pages or hiding a Browser keeps its page state; closing the Browser releases its native
pages while retaining the saved addresses for reopening.

### Search across the workspace

Press **Cmd+Shift+F** on macOS or **Ctrl+Shift+F** elsewhere to open quick search; the shortcut is
remappable. Use **Open in Search** to keep the query in a Search tab. Choose a scope or type a known
prefix, such as `f:` for files. **Show all** opens one domain's paged results. A failed domain can
leave other results available, with a problem shown alongside them. Results are bounded previews, so
a displayed total is not a count of every possible source match.

Search finds files, your projects, your secrets, the packages the Store lists that you have not
installed yet, and whatever your mini apps offer through their own search providers. It matches
words, not meaning. Chats are searched in the chat itself.

### Chat context from the editor

The chat is Localix Code's, and its composer shows the editor's focused file as a chip: the file,
and the lines when some are selected. The visible file tab publishes them, and a chat opened later
starts with the latest. A file the agent names opens in the editor, and a path outside every project
does not open: Localix says so.

### Terminal as a working surface

Terminal tabs attach to server-owned PTYs and replay retained scrollback after a supported
reconnection to the same live API process. A restored layout does not restore a PTY after an API
restart. The UI keeps a bounded in-memory output tail for remounts; an explicit relaunch starts a
new process.

Recognized `file:line` output opens the file in the grid, while recognized URLs open through the
client platform boundary. Shell integration can add command outcome marks, prompt navigation, sticky
command headers, output-aware quick fixes, and copy or rerun actions.

The terminal confirms unsafe multiline paste when bracketed-paste handling cannot make it harmless.

## Configuration

Open **Settings → Shortcuts** to rebind configurable commands. The defaults below come from the
shared shortcut catalog. Stored chords are platform-neutral: `mod` resolves to Command on Apple
platforms and Control elsewhere, while `secondary` resolves to Control on Apple platforms and
Meta/Windows/Super elsewhere. Matching remains exact, so the non-primary modifier cannot trigger a
primary shortcut.

| Command                         | Default                   |
| ------------------------------- | ------------------------- |
| Go to file                      | `Cmd/Ctrl+P`              |
| Switch project                  | `Cmd/Ctrl+Alt+P`          |
| New chat                        | `Cmd/Ctrl+Alt+N`          |
| Toggle sidebar                  | `Cmd/Ctrl+B`              |
| Maximize or restore a group     | `Cmd/Ctrl+J`              |
| Open a terminal                 | `Cmd/Ctrl+\``             |
| Focus next or previous group    | `Cmd/Ctrl+Alt+Down/Up`    |
| Cycle tabs in the focused group | `Cmd/Ctrl+Alt+Right/Left` |
| Move between workspace parts    | `F6` / `Shift+F6`         |

## Limits

- The grid is not a filesystem-isolation boundary. Project tabs are separate UI state, but chats and
  terminals in one project work in the same folder.
- On mobile, the stored column widths remain intact, but only the focused group is rendered at full
  width.
- Layout persistence is local browser storage. It does not synchronize between clients, and only tab
  kinds marked restorable return after reload.
- Each group keeps at most 12 file tabs. Opening more closes the oldest non-active file tabs in that
  group.
- A disabled mini app can leave a saved tab pending until mini app activation resolves. Once the
  mini app is authoritatively unavailable, the grid removes that contributed tab.
- Editor diagnostics, completion, rename, code actions, and formatting require a matching language
  server. The grid itself does not provide those operations.
- A preview tab does not make Visual Feedback available. Source-mapped capture still requires a
  Localix preview with the probe connected.
- Terminal command marks and output-aware actions depend on supported shell integration and parsed
  output. A dead or unreachable PTY can require an explicit replacement terminal.

## Related guides

- [Projects and chat](sessions-and-projects.md)
- [Native workspace tabs](native-workspace-tabs.md)
- [Mini apps](mini-apps.md)
- [Build a mini app](../extending/mini-apps.md)

## Source of truth

- [Global search scopes](https://github.com/localixai/localix-studio/blob/main/apps/api/src/boot/search.ts)
- [Surface registry](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/widgets/editor-grid/ui/registry.tsx)
- [Split rendering](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/widgets/editor-grid/ui/GridView.tsx)
- [Placement policy](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/entities/workspace-grid/model/placement.ts)
- [Scope and restoration](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/entities/workspace-grid/model/scope.ts)
  ·
  [apps/ui/src/entities/workspace-grid/model/persistence.ts](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/entities/workspace-grid/model/persistence.ts)
- [Tab operations and cap](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/entities/workspace-grid/model/itemOps.ts)
- [Shortcut catalog](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/keybindings/catalog.ts)
- [The editor's context for the chat](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/shared/lib/chatEditorContext.ts)
- [Interactive terminal](https://github.com/localixai/localix-studio/blob/main/apps/ui/src/features/terminal/ui/TerminalPane.tsx)
