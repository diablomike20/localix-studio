# Store

The Store is where you find, install, update and remove what Localix can add: mini apps and Claude
Code plugins, from the [Localix marketplace](https://github.com/localixai/localix-marketplace),
Localix Community and Anthropic's official and community plugin marketplaces. Use this page to see
where its packages come from and what happens before anything is installed.

## What you can do

| Outcome                         | How                                                                | Boundary                                                                  |
| ------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------- |
| Open the Store                  | The rail's **+**, **Open the Store** in Settings, or the palette   | It opens in one tab of its own, on Discover.                              |
| Browse mini apps or plugins     | The **Mini apps** and **Plugins** tabs                             | Every package of every source you have, one card per package.             |
| Search everything               | The search field at the top of the Store                           | Finds by words.                                                           |
| Find a package from anywhere    | Type `store` and a word in the search palette                      | At most five packages you have not installed; Enter opens its Store page. |
| See what a plugin adds and runs | Open its card; **Permissions** shows its plan                      | A plugin from another repository is fetched once to read it.              |
| Install a package               | **Get** on its card or page                                        | A community package, or one that runs programs, asks for your yes first.  |
| Update, turn off or remove it   | The menu beside the button on its page; **Updates** in the library | A package you turn off stays installed.                                   |
| Add or remove a source          | Store → **Sources**                                                | A source that came with Localix cannot be removed.                        |

## How it works

### Finding your way

The Store opens in its own tab. The top row holds a search across everything and your library on the
right: **Installed**, **Updates** (with how many wait; it is there only when something waits),
**Yours** and **Sources**. Under it the catalog is a row of tabs: **Discover**, a tab for each kind
of package you install (**Mini apps**, **Plugins**), and a tab for each kind of part the sources
list (**Skills**, **Agents** and **MCP servers** first, the rest under **More**). A tab with nothing
on it is not shown.

The Store lays itself out by its own width, not the window's. In a narrow pane the library shows
only its icons, and the catalog's tabs scroll sideways if they still do not fit. Rows of tiles show
only whole tiles, as many side by side as fit, and **See all** opens the rest. In a narrow tab lists
have one column and a package page pins **Get** to the bottom. Nothing ever scrolls the page
sideways.

![Discover: Start here, rows by kind and the categories](../assets/screenshots/store/discover--2026-12-03.png)

### Discover

Discover is one answer from the Store, top to bottom: a strip of updates when there are any (**See
updates**, **Update all**), **Start here**, editorial **Collections**, a row per kind of package and
**New & updated**, then the categories. A part with nothing in it is left out. Rows come from what
the sources publish and how much their trust weighs; Localix does not look at your tabs, your
project or your chats to choose them.

### Shelves and lists

A shelf is a list read a page at a time as you scroll, and only the rows on screen exist, so a shelf
of thousands of plugins opens at once. Category tabs narrow it, with the ones that do not fit under
**More**, and a source menu narrows it to one marketplace. A plugin without an icon shows its first
letters on a tile, in a colour taken from its name. A shield means Localix or Anthropic publishes
it; a package from a community source says **Community**.

![The Plugins shelf, a long list read a page at a time](../assets/screenshots/store/plugins--2026-12-03.png)

![The Mini apps shelf: Open on the installed ones with a screen, Get on the rest](../assets/screenshots/store/mini-apps--2026-12-03.png)

A tab for a kind of part lists the parts themselves: each skill, agent or command with what it does
and the package it comes from. Choosing a row opens that package's page on **What's inside** with
the part marked. Getting a part gets the whole package.

![The Commands shelf, each command with the package it comes from](../assets/screenshots/store/commands--2026-12-03.png)

### Your library

**Installed** lists what you installed from a source: where, and which version. **Updates** lists
what has a newer version, with **Update now** on each row and **Update all** above. **Yours** is
what you made on this computer, which is not installed from any source. **Sources** is the next
section.

### A package's page

A page opens with the icon, name, publisher and trust, and **Get**, with a menu beside it. Before it
is installed the menu says where to get it: **Get for you** (every project) or **Get for** the open
project alone, for the kinds that can be installed per project. Under the header come the facts
(kind, category, version, size, source, whether it runs code, where else it is listed), the
screenshots, the description as the chat renders Markdown, and what's new. Tabs list **What's
inside**, **Permissions** (the plan) and **Versions**, followed by **More from** the publisher and
**You might also like**. The page opens at once from what the shelf knew, and a plugin whose files
live elsewhere fills in its contents when they have been read.

**What's inside** groups the parts by kind, in the order you meet them: screens and commands, skills
and agents, then what the agent gets (tools, MCP servers) and last what runs on its own (hooks,
monitors, a backend). Each group is headed with its count (**Skills · 6**, or just **Hook** for
one), and each row says what the part does: a skill's own description, or when a hook runs
(`PostToolUse` is _After each tool the agent uses_).

![A mini app's page: screenshots, description, what is inside](../assets/screenshots/store/listing--2026-12-03.png)

### Get

**Get** is one button for every state: it shows progress while it installs, becomes **Open** once
installed and **Update** when a newer version is offered, and **Retry** after a failure. A package
that cannot run here has no button, only a word on why (**Taken back** when its marketplace pulled
it).

Once a package is installed the menu beside the button holds its options: **Update automatically**
(mini apps from a signed marketplace), **Also get for you** or for the open project, **Configure**
when it has settings, **Disable** (the button then says **Enable**; a package turned off stays
installed) and **Remove**. When it is installed in both scopes, the last two name the scope
(**Disable for you**, **Remove for you**). On the macOS desktop an app with a screen of its own also
offers **Install as app**; see [Mac apps](mini-app-mac-apps.md).

Plugins are installed by Claude Code's own `claude plugin` commands, so they land where Claude Code
keeps plugins and your agent sees them. Mini apps install into Localix.

### Where packages come from

A fresh profile starts with these sources. From the sources nothing is installed or switched on by
the Store itself; the exception is the recommended mini apps, below. The Localix marketplace is one
repository, the [Localix marketplace](https://github.com/localixai/localix-marketplace): its
releases publish the mini app marketplace, and its `plugins` folder is the plugin marketplace.
[Localix Community](https://github.com/localixai/localix-community) is a list of other people's mini
apps and plugins. The core names none of their packages.

| Source                                | Kind      | Trust     | Shown as                                                  |
| ------------------------------------- | --------- | --------- | --------------------------------------------------------- |
| The Localix marketplace               | Mini apps | Localix   | Localix's mini apps; its picks reach **Discover**.        |
| The Localix marketplace               | Plugins   | Localix   | Localix's own plugins; its picks reach **Discover**.      |
| Localix Community                     | Mini apps | Community | Mini apps by their authors; Localix does not review them. |
| Localix Community                     | Plugins   | Community | Plugins by their authors; Localix does not review them.   |
| `anthropics/claude-plugins-official`  | Plugins   | Official  | Anthropic's reviewed plugins.                             |
| `anthropics/claude-plugins-community` | Plugins   | Community | Plugins by their authors; Localix does not review them.   |

**Sources** lists them by kind (**Mini app marketplaces**, **Claude Code marketplaces**) with **Add
source…**. A row's menu has **Update now**, and **Remove…** for a source you added; what you
installed from a removed source stays. A source that came with Localix has no Remove.

A marketplace you add yourself counts as community. One that is already registered, by you or by
your Claude Code settings, is reused rather than added twice.

When two sources list the same package (the same repository and folder, or the same npm name), it
shows once, under the more trusted source, and its page says where else it is listed.

### Recommended mini apps

The Localix marketplace names a few of its mini apps as recommended, and Localix installs them in
the background without asking, on a new installation. Each is installed once; one you remove is not
added back. Progress shows in the Event Center's **In progress**. Installed mini apps check their
marketplace for a newer version a minute after start and then every six hours. See
[Recommended apps](mini-apps.md#recommended-apps).

### An app for a file

When you open a file that no installed app opens and a mini app in the Store says it does, one line
above the file names it: **Documents opens this file**, with **Install Documents**. Localix's own
apps install at once and the file switches to them; one that must ask first opens its page in the
Store, where you read what it runs and say yes.

Over a file the editor shows (a CSV) the line also offers **Keep in editor**; over one Localix can
only call a binary (a Word document, an e-book, a SQLite database), **×** does the same. Either
answer is for that kind of file (every `.csv`, not a PDF) for good. The line goes once an app that
opens the file is installed. Only what a mini app declares in its `fileAssociations` counts, never a
guess, and a kind it ranks `None` (a reader that also shows Markdown) is not offered.

## Limits

- No ratings, reviews or install counts: Localix has no server to hold them.
- A community plugin's contents are unknown until its page has been opened once.
- Plugins are installed by Claude Code's `claude` command. Without it on the machine the Store lists
  plugins but cannot install them.

## Related guides

- [Mini apps](mini-apps.md)
- [Claude Code plugins](../extending/claude-code-plugins.md)

## Source of truth

- [Store feature](https://github.com/localixai/localix-studio/tree/main/apps/api/src/features/store)
- [Default sources](https://github.com/localixai/localix-studio/blob/main/packages/store/src/default-sources.ts)
- [Plugins in the Store](https://github.com/localixai/localix-studio/tree/main/apps/api/src/features/claude-plugins)
- [Mini apps in the Store](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/mini-apps/store-provider.ts)
- [The Store's screens](https://github.com/localixai/localix-studio/tree/main/apps/ui/src/features/store)
