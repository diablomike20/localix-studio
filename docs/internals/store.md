# Store design

The Store is the one place where a person finds, installs, updates and removes what Localix can add:
mini apps and Claude Code plugins. This page is the design contract for contributors: the hierarchy,
the provider port, the screens and how each part is built.

Status: implemented. The Store feature (contract, index, routes), the providers for mini apps and
plugins, and the Store UI on the kit are all in place (see [Source of truth](#source-of-truth)). The
sections after [Limits](#limits) describe what is built, part by part.

## Terminology

| Term      | Meaning                                                                          | Boundary                                                              |
| --------- | -------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Package   | What is downloaded, versioned, installed and removed as one unit.                | Kinds: mini app, plugin.                                              |
| Component | Something a package adds: a skill, agent, command, hook, mod, MCP or LSP server. | Never installed alone; it is a fact about a package.                  |
| Source    | Where a provider reads packages from: a marketplace, a registry.                 | Owned by its provider; the Store only shows sources side by side.     |
| Provider  | The feature that owns one package kind and serves it through the Store port.     | Keeps its own records, routes, storage and slash command (X3).        |
| Listing   | The Store's read-only projection of one package for display and search.          | A view, rebuilt from providers; never a record anything else trusts.  |
| Shelf     | A Store section: a package kind, a component kind, or a library view.            | Derived from listings; an empty shelf is hidden; no name is on two.   |
| Install   | A package present in one scope, with its version and enabled state.              | Scopes: `user` and `project` (Claude Code's `local`).                 |
| Plan      | What an install will add and run, computed before anything is written.           | Shown before install whenever the package runs code or is unverified. |

## Principles

1. **Browse by capability, install by package.** A person looking for skills sees the skills of
   every plugin, labelled with what else comes with it. Installing always installs the whole
   package, because that is what Claude Code installs too.
2. **The shell knows the contract, never a format.** The Store renders listings, plans and jobs. It
   never parses a mini app's `.localix-mini-app/mini-app.json`, `plugin.json` or `server.json`; that
   stays with the provider.
3. **Providers own everything they store.** Records, sources, install folders, routes and slash
   commands stay in `features/mini-apps` and `features/claude-plugins` (X1, X3). The Store calls
   them through a port wired in `bootstrap/` (A4) and imports neither.
4. **Derived, rebuildable index.** The Store keeps no table of packages. Its index is rebuilt from
   providers at start and refreshed on their change notices (C rules).
5. **Show what runs.** Text-only packages install in one click. A package with hooks, mods, a
   backend, a stdio MCP or LSP server, or a `bin` shows its plan first.
6. **Nothing installs without a click**, except the documented one-time mini apps a marketplace
   Localix vouches for installs by default (`features/mini-apps/recommended.ts`). There are no
   built-in plugins.
7. **Growth is additive.** A new package kind is one provider plus a label and a glyph. A new
   component kind is one enum value; its shelf appears when a listing reports it.

## Hierarchy

```text
Store
├── Discover                editorial picks and rows by kind, across kinds
├── Packages                one shelf per package kind
│   ├── Mini apps           provider: features/mini-apps          sources: mini app marketplaces
│   └── Plugins             provider: features/claude-plugins     sources: Claude Code marketplaces
├── What packages give      one shelf per component kind, filled from listings' contents
│   └── Skills · Agents · Commands · Mods · Hooks · MCP servers · LSP · Output styles
├── Library
│   ├── Installed           what came from a source (not Yours, not bundled), with scope and state
│   ├── Updates             installs with a newer version, "Update all"
│   └── Yours               what the person made on this computer, installed from no source
└── Sources                 each provider's sources, grouped by provider; add with a preview
```

A listing appears on its kind's shelf (mini apps, plugins) and on one capability shelf per component
it contains, so the "Skills" shelf shows the skills of every plugin together, with one count, each
row saying which package it is from ("In <plugin>").

## Contract

The contract is a neutral package of types and schemas (Zod), imported by the Store feature, the
providers and the UI. It names no provider.

```ts
type PackageKind = 'mini-app' | 'plugin'
type ComponentKind =
  | 'skill'
  | 'agent'
  | 'command'
  | 'hook'
  | 'mod'
  | 'mcp-server'
  | 'lsp-server'
  | 'output-style'
  | 'monitor'
  | 'theme'
  | 'screen'
  | 'backend'
  | 'agent-tool'
type Scope = 'user' | 'project'

interface ListingRef {
  kind: PackageKind
  id: string
} // id is stable across sources' refreshes

interface Listing {
  ref: ListingRef
  name: string
  displayName: string
  summary: string
  icon?: string // a provider media URL; absent → a monogram tile
  category?: string
  tags: string[]
  publisher: { name: string; verified: boolean }
  source: { id: string; label: string }
  version?: string
  contents: Partial<Record<ComponentKind, number>> | 'unknown'
  runsCode: boolean | 'unknown'
  featured: boolean
  recommended: boolean
  installs: Array<{ scope: Scope; version?: string; enabled: boolean; updateTo?: string }>
  job?: {
    action: 'install' | 'update' | 'remove'
    phase: JobPhase
    received?: number
    total?: number
    error?: string
  }
  incompatible?: string // why it cannot be installed here
  components?: Array<{ kind: ComponentKind; name: string; description?: string }> // when known before install
  configure?: string // a localix:// address of the provider's own settings for it
}

interface ListingDetail extends Listing {
  readme: string | null
  media: Array<{ url: string; caption?: string }>
  facts: Array<{ label: string; value: string }> // license, size, API version, homepage …
  components: Array<{ kind: ComponentKind; name: string; description?: string }>
  notice?: { text: string; action?: { id: string; label: string } } // shown above the page, with one action
}

interface InstallPlan {
  scope: Scope
  adds: ListingDetail['components']
  runs: Array<{ kind: ComponentKind; name: string; command?: string }>
  network: string[] // hosts a remote MCP server or backend reaches, when declared
  requires: ListingRef[] // dependencies installed with it, same kind only (X1)
  warnings: string[] // unverified publisher, command source, incompatible API …
  needsConsent: boolean
}
```

`JobPhase` is `queued | downloading | installing | done | failed`, the union of today's mini app and
plugin phases.

## Provider port

```ts
interface StoreProvider {
  kind: PackageKind
  listings(actor: StoreActor): Promise<{ listings: Listing[]; problems: string[] }>
  detail(id: string, actor: StoreActor): Promise<ListingDetail>
  plan?(id: string, scope: Scope, actor: StoreActor): Promise<InstallPlan> // may fetch the package
  install?(id: string, scope: Scope, consent: { plan: boolean }, actor: StoreActor): Promise<void>
  update?(id: string, scope: Scope, actor: StoreActor): Promise<void>
  remove(id: string, scope: Scope, actor: StoreActor): Promise<RemoveResult | void>
  setEnabled?(id: string, scope: Scope, enabled: boolean, actor: StoreActor): Promise<void>
  setAutoUpdate?(id: string, on: boolean, actor: StoreActor): Promise<void>
  config?(id: string, scope: Scope, actor: StoreActor): Promise<ListingConfig | null>
  setConfig?(
    id: string,
    scope: Scope,
    values: Record<string, ConfigValue>,
    actor: StoreActor,
  ): Promise<void>
  refresh?(): Promise<void> // re-read sources
  sources?(): Promise<SourceView[]>
  previewSource?(input: string): Promise<SourcePreview>
  addSource?(input: string): Promise<void>
  removeSource?(id: string): Promise<void>
  refreshSource?(id: string): Promise<void>
  projectInstalls?(actor: StoreActor & { projectId: string }): Promise<ProjectInstall[]>
  openers?(path: string, actor: StoreActor): Promise<Listing[]> // packages that open a file
  editorial?(): Promise<Editorial[]> // the picks for Discover
  subscribe(onChange: () => void): () => void
}
```

Domain errors stay the provider's; the Store routes map them to HTTP (A7). A provider that lacks a
capability omits the method and the UI hides the control.

## Configuration

A package's own settings live on its page, in a **Settings** tab, never in Settings. A listing says
`configurable`; `GET /rpc/store/:kind/:id/config?scope=` returns a `ListingConfig` — `fields` (a
key, label, help, a type of `string | number | boolean | choice | list`, `required`, `secret`), the
`values`, which secrets are `set`, the `scope` shown, the `scopes` it is installed in and a
`revision` — and `POST` of the same path saves some of the values. The provider owns the storage
(X3): the Store only validates the request's shape. A secret's value never leaves the server, only
whether it is set. A save sends back the `revision` it read, and a provider whose settings changed
meanwhile refuses with a conflict. One form renders every kind
(`apps/ui/src/features/store/ui/ConfigForm.tsx`), so a field type is added once.

A `choice` takes one of the field's `options`; a `list` is its items, kept as a list of strings.

**Saving is explicit**: Save, Revert and Cmd/Ctrl+S, with the unsaved state said beside them. A
setting reaches running code (a server restarts, a plugin reloads), and a secret or a half-typed
address must not apply while it is typed; a form that saves per keystroke would restart a server for
every character. The form sends only the keys that changed, a refusal is said beside Save and the
edits stay. Preferences that are plain switches (Settings → Preferences) stay live: they change
nothing running.

## How it works

| Piece         | Owner                     | What it does                                                                                       |
| ------------- | ------------------------- | -------------------------------------------------------------------------------------------------- |
| Store feature | `features/store`          | Holds the provider list, the index, `/rpc/store` routes and the `store` and `store-sources` pokes. |
| Index         | Store feature             | A SQLite FTS5 file in the cache folder: listings, components, state, facets (`store-scale.md`).    |
| Mini apps     | `features/mini-apps`      | Adapts `store.ts`, `store-detail.ts`, `marketplaces.ts`; its routes stay for its own pages.        |
| Plugins       | `features/claude-plugins` | Lists marketplace entries, counts components, installs through Claude Code's `claude plugin`.      |
| Wiring        | `bootstrap/`              | Builds each provider and hands the list to the Store (A4).                                         |
| Activity      | Store feature             | One jobs-and-updates feed for the Event Center and the Store's Updates.                            |

Routes, all under `/rpc/store`:

| Route                                                                      | Purpose                                       |
| -------------------------------------------------------------------------- | --------------------------------------------- |
| GET `/listings?shelf=&q=&scope=&installed=`                                | One page of listings and the facet counts.    |
| GET `/:kind/:id`                                                           | Listing detail.                               |
| POST `/:kind/:id/plan`                                                     | Install plan for a scope.                     |
| POST `/:kind/:id/install`, `/update`, `/remove`, `/enable`                 | Queue a job or switch an install; 202 or 204. |
| GET `/sources`, POST `/sources/preview`, `/sources/add`, `/sources/remove` | Sources, routed to the provider by kind.      |
| GET `/activity`, POST `/updates/apply`                                     | Jobs and available updates across kinds.      |

Plugin contents before install: an entry whose source is a relative path is already in the
marketplace checkout, so its folder is read for the counts. A remote entry reports `'unknown'` until
its detail page asks for a plan, which fetches it. Installing, updating, switching and removing a
plugin are Claude Code's own commands, run one at a time by the provider (`claude-plugins/jobs.ts`);
with no `claude` on the machine, what is listed cannot be installed.

Icons: a mini app ships its own. A plugin without one gets a monogram tile drawn by the UI from the
display name; marketplace entries may add an `icon` path later, read only from the local checkout.

## Screens

```text
┌ Store ───────────────────────────────────────────────────────────────────────┐
│ [ Search everything…                               ]                          │
├──────────────┬───────────────────────────────────────────────────────────────┤
│ Discover     │  Featured                                                      │
│ PACKAGES     │  ┌────────┐ ┌────────┐ ┌────────┐                              │
│  Mini apps   │  │ ▣ Git  │ │ ◆ wf   │ │ ▣ Docs │   card: tile, name, kind,    │
│  Plugins     │  │ app    │ │ plugin │ │ app    │   publisher ✓, summary,      │
│ WHAT PACKAGES│  └────────┘ └────────┘ └────────┘   "2 skills · 1 mod · runs", │
│ GIVE         │                                     install icon buttons       │
│  Skills      │  Start here                                                    │
│  Agents      │  …                                                             │
│  Mods        │                                                                │
│ LIBRARY      │                                                                │
│  Installed   │                                                                │
│  Updates  3  │                                                                │
│  Yours       │                                                                │
│ Sources      │                                                                │
└──────────────┴───────────────────────────────────────────────────────────────┘
```

- **Card** is the same for every kind; kind is a small label, not a different layout.
- **Detail** has a hero (tile, name, publisher, install button with a scope menu), the media
  carousel, then tabs Overview · What's inside · Permissions · Versions, then "More from this
  source". Permissions is the plan.
- **Installed** is a dense list: tile, name, kind, scope, version, enabled switch, menu (Update,
  Configure, Remove). Configure opens the item's page on its Settings tab.
- **Sources** groups by provider: mini app marketplaces, Claude Code marketplaces, later registries.
  Adding one previews it first, as the mini app marketplace dialog does today.

The Store is one work item kind, `store`, with payload `{ shelf?, ref?, addSource? }`. A restored
`mini-app-store` tab opens the Store on the Mini apps shelf. Generic pieces (card, card grid,
carousel, shelf nav) go to `packages/kit`; the screens live in one UI slice that renders the
contract and knows no provider.

## Limits

- No ratings, reviews, accounts or payments: there is no Localix backend to hold them.
- No cross-kind dependencies: a plugin cannot require a mini app (X1).
- Search is the global search service's `store` provider: FTS5 words, ranked
  ([Store sources, ranking and search](store-scale.md)).
- Project scope is in the contract; the UI offers it for plugins and never for mini apps, which are
  per person.

## Related guides

- [Plugins and mini apps](plugins-and-mini-apps.md)
- [Architecture rules](architecture/README.md)
- [Visual system](visual-system.md)

## Provider and listing details

- **The person is named.** Every provider call but `refresh`, `subscribe` and the source methods
  takes a `StoreActor` (`{ userId }`): enabled state and the yes to run a mini app are the person's.
  `listings` also returns the sources it could not read, shown above the shelf.
- **Two listing fields more.** `components` lists what it contains, one by one (kind, name,
  description), when the provider knows before install: the search reads it and the capability
  shelves list it. `configure` is the address the Installed menu's **Configure** opens. Neither
  names a provider.
- **A capability shelf lists components, not packages.** Commands shows one row per command: its
  name, what it does and "In _Name_ · Mini app" beside the package's tile, with a filter and an
  "Installed only" switch and no category tabs or groups. A row opens the package on What's inside
  with that component marked; its button says it installs the package ("Install _Name_").
- **Cards** keep the mini app rows' layout: tile, name and verified mark, one line of summary, tags,
  actions. The kind is said off its own shelf; what is inside only where it tells the package apart
  from the others of its kind (a screen and agent tools never; "Runs code" only on the page). A
  featured listing not yet installed shows once, in Featured, not again in Available.
- **Install extras.** Beside Install a listing can offer what another UI feature provides through
  `provideStoreInstallExtra` (`shared/lib/storeInstallExtra.ts`): a label, a hint, a glyph and what
  it makes. Mini apps provide **Install as app** (a desktop app, macOS shell only); the Store draws
  each one as a row of the menu beside Get on the page and Add or Remove once installed, and names
  no provider.
- **Narrow panes.** The cards are one column until the content column itself is wide, and below
  42rem of Store width the shelf column becomes one section picker beside the search.
- **Shelf ids** are `discover`, `installed`, `updates`, `yours`, `package:<kind>` and
  `capability:<component>` (`shelves.ts`); the UI adds `sources`. Only `PACKAGE_SHELF_KINDS` (mini
  app, plugin) are package shelves. Only the components a person browses by get a capability shelf
  (`BROWSABLE_COMPONENT_KINDS`: skill, agent, command, hook, mod, MCP and LSP server, output style).
  A screen, a backend, agent tools, monitors and themes are how a package works: they stay facts in
  What's inside, and a backend counts toward "Runs code".
- **Mini app contents** come from the offer: a `workbench` surface is a screen, the `agent` surface
  is agent tools and a backend (so `runsCode`), and each declared command counts. Its plan warns
  about and needs consent for an unverified publisher (the store's `acceptUnverified`); its only
  scope is `user`.
- **The index** is rebuilt on the next read after a provider's `subscribe` fires or the relay sends
  a `store` poke for a `mini-app` or `mini-app.marketplace` notice (`bootstrap/store.ts`).
- **Activity.** `/rpc/store/activity` and `/updates/apply` carry every kind's jobs and updates; see
  [Plugins, activity and trust](#plugins-activity-and-trust).
- **Sources** offers "Add …" for every kind whose provider can add one (`addable`).

## Plugins, activity and trust

The API side of the plugins provider and the Store's shared services; the screens that use all of it
are under [UI](#ui).

- **Plugins are listings.** `features/claude-plugins/provider.ts` lists every entry of every
  marketplace Claude Code knows (`claude plugin marketplace list`), with what the entry gives
  (display name, author as publisher, category, tags, version, homepage), and takes what is
  installed from `claude plugin list`, so a plugin installed from Claude Code itself shows too. An
  entry inside the marketplace checkout is read from its folder for its components and plan; a
  remote one is `unknown` until its page is opened. The plan lists hooks, a mod, stdio MCP and LSP
  servers, monitors and `bin/` as what runs, and remote MCP hosts as network; it needs a yes for a
  community marketplace or code that runs. `user` is a global install, `project` the open project's
  (`StoreActor.projectId`, sent as `projectId` on the write routes). Installs and updates are jobs
  run one at a time (`jobs.ts`), shown through the listing's `job` field, so `/rpc/store/activity`
  covers plugin jobs and updates. The sources are read once and kept until a refresh or a source
  write says they moved; no timer reads them again.
- **One activity feed.** The Event Center's In progress and the Store's Updates read
  `/rpc/store/activity` on the `store` poke: one row per job of any kind, opening its page in the
  Store, and one offer for every package update, whose **Update all** is `/updates/apply`.
- **Trust.** `listing.source` carries `trust` and `weight`, a `SourceView` its `trust`. A listing
  also says its `origin`, `alsoIn`, `homepage` and `updatedAt`. `trust` belongs to a source and is
  said by the provider that owns it: a marketplace sets `localix`, `official` or `community`; what
  has no source to rate (a mini app the person made on this computer) leaves it out. The UI labels
  only what carries it (a verified mark, or a quiet "Community") and never infers a label for the
  rest; the index keeps `null` for it, so it is neither a `community` nor a trusted result, and
  ranks it with community's weight.
- **Paging and filters.** `/listings` takes `cursor`, `limit` (40, at most 500), `category`,
  `source`, `trust` and `projectId`, and answers `nextCursor` and, for a search, `strategy`. The UI
  client reads one page per call (`storeApi.page`).
- **Capability counts are components.** A capability shelf's count is how many components it lists,
  not how many packages hold them.
- **Search hits open the Store.** A `store` hit's address is
  `localix://ui/work-item/store?kind=<kind>&id=<id>`; the Store's UI location opens on that page.

### Discover as built

`GET /rpc/store/discover` answers `{ updates: { count }, rows, categories, listings }`: a
`Collection` is `{ id, title, subtitle?, style: 'row' | 'grid', items: ListingRef[], source? }`, and
every listing an item names is in `listings`.

| Part             | From                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------- |
| Start here       | What editorial sources recommend, every kind, by score.                                           |
| Collections      | An editorial source's picks, mixing kinds, in the order it gives.                                 |
| New & updated    | Versions published in the last 90 days, newest first; left out when no source dates its versions. |
| One row per kind | "Mini apps", "Plugins", by score.                                                                 |

A provider hands its picks over through the port's optional `editorial()`. A mini app marketplace
states its curation (`docs/extending/mini-app-marketplace.md`, "Curation") on each app entry
(`featured`, `installByDefault`, and `suggestFor`, which the Store reads but no screen uses now) and
its `collections` at the top; the `localix` plugin marketplace states the same on
`plugins[].localix` and under `metadata.localix.collections`, which `claude plugin validate` accepts
with an unknown-field warning and Claude Code ignores. An item is a name of the source's own kind,
or `<kind>:<id>`. Only an editorial source's picks are read, and a community listing never reaches
Start here or a collection. A listing's page adds `related` (more from its publisher) and `similar`
(its category, sharing a tag), and `linked`, the listings both name, so the page draws those rows in
one read. When no editorial source can be read (offline, or a marketplace not published yet), Start
here is the `localix` and `official` listing by score, so Discover is never empty while official
listings exist.

### Sources and project installs

- **Sources say how they are.** A `SourceView` adds `syncedAt` (the provider's own fetch time, else
  when the Store last indexed it), `problem` (why it could not be read, in one sentence: a
  marketplace whose listing is unreadable is still a source, with 0 packages) and `defaultSource`
  (on the default list: built in, so it has no Remove). `GET /sources` answers
  `{ sources, addable }`, `addable` being the kinds whose provider can preview and add one.
  `POST /sources/refresh` reads one source again (a mini app marketplace refresh reads every
  marketplace), through the port's optional `refreshSource`.
- **An unread source is said where it matters.** A provider's `problems` are tagged with its kind
  when it is synced (`StoreProblem`: `kind`, `message`), and a listing page carries only those of
  the kinds its shelf lists (`shelfKinds`, `page-problems.ts`): a plugin marketplace on Plugins and
  on the shelves of what plugins give, a mini app marketplace on Mini apps and Commands, nothing on
  Discover, a search or the library. The list says it in one line that leads to Sources, which says
  which source and why.
- **The open project's installs.** `GET /:kind/:id?projectId=` shows that project's install on the
  page; `GET /listings?projectId=` lays the project's installs over the page through the port's
  optional `projectInstalls(actor)` (plugins only), and the first page of Installed adds what is
  installed only in that project. The index keeps the person's installs alone.
- **A remote plugin's page answers at once.** Opening it no longer waits for the shallow fetch
  (about 0.5–1.5 s on GitHub): the page shows what the marketplace says with `contents: 'unknown'`,
  the fetch runs behind it, and its end is a `store` poke, after which the page reads its readme and
  components. A plan still waits for the fetch.

### UI

`apps/ui/src/features/store/`. Every part reads the Store through one `StoreScope` (client, open
project, `open`, `show`, `goTo`, Get and its siblings), provided by `StoreView`; the UI knows no
provider (X1, A8) and only reads or writes through the Store client.

- **Tiles** (`TileCard`): the icon, the name in up to two lines, one quiet meta line (publisher, a
  verified mark, then the kind, which is kept when the publisher is cut) and the Get pill at the
  right of the same row. Every tile is as tall as its icon, so a row is even. A row (`ShelfRow` with
  `columns`) is a grid of whole tiles, never one cut at the edge: Discover shows at most two rows of
  it and "See all" has the rest; a package page's rows wrap to show every tile. Categories are chips
  that wrap.
- **The bar** (`ui/StoreNav.tsx`, `storeNav` in `model/navigation.ts`): the search and the library
  (Installed, Updates, Yours, Sources) on one row, the catalog as a kit `TabBar` under it: Discover,
  the package kinds, then the capability shelves the sources fill (Skills, Agents and MCP servers
  lead). The other kinds packages give sit in a More menu in the bar's trailing slot, named for the
  one chosen. Only Updates carries a count. There is no section column; Settings draws its sections
  as tabs too.
- **Layout by the pane's own width** (`model/layout.ts`): wide at 1100px and over, medium from 760,
  narrow below, measured with `useElementWidth` on the Store's root, not the window. Tile columns
  (`tileColumns`: 1 below 560px, 2 below 860, 3 below 1200, then 4), list columns and where a
  package page puts its facts follow it.
- **Discover** renders `/rpc/store/discover` (updates, rows, collections, categories) and sends
  `projectId`. A row's "See all" shows a `list` view, a paged query or a fixed set of refs.
- **Lists are cursor-paged and virtualized** (`PagedList`): `useSWRInfinite` over the keyset cursor,
  the next page asked when the window nears the end, rows windowed with `@tanstack/react-virtual`. A
  card's pointer or focus prefetches its page (`prefetchDetail`, after a short intent delay).
- **One Get** (`GetAction`, `getState.ts`): Get, progress, Open, Enable (every install turned off),
  Update, Retry. A plan that needs consent, or a community source, opens `ConsentSheet` first (what
  runs, hosts, source and trust, scope for a plugin with an open project); nothing is sent until
  Install.
- **Install extras** ("Install as app") appear in the menu beside a package page's Get only, never
  on list cards, and a failed one is said once above the content.
- **Filters survive opening a page**: `useRemembered` in `StoreMemoryContext` keeps a list's
  category and source by its query, so Back returns to the list as it was.
- **Search** debounces 150 ms (`useDebounced`, the delay injected in tests) and shows packages and
  components as two groups with chips.
- **Sources are not in the index, so they have their own poke.** `store-sources` fires the moment a
  source write (switch, read again, add, remove) is done, and after a sync when what the sources
  look like (`sourcesOf`, compared as text) moved on its own; the Sources page reads on it, never on
  `store`. The plugin provider's marketplace list is one `known.json`: every change to it takes the
  one registry lock and is written aside and renamed in.
- **Sources** shows a source's own problem on its row, quietly; the one Add dialog previews every
  addable kind and asks only when both formats match.

### Yours as built

A listing may say `authored: 'user'`: made by the person on this computer, not fetched from a
source. The `yours` shelf lists exactly those, installed or not.

**Installed and Yours do not overlap.** Installed is what came from a source: a listing with an
install that is not `authored`. What the person made is on Yours and nowhere else in the Library.
The index keeps `authored` as a column; it is derived, so adding one is a `STORE_INDEX_VERSION`
bump: the old file is deleted and rebuilt, never migrated.

## Source of truth

- [The contract](../../packages/store/src/contract.ts),
  [the port](../../packages/store/src/provider.ts) and
  [shelves](../../packages/store/src/shelves.ts)
- [Store service](../../apps/api/src/features/store/service.ts),
  [index](../../apps/api/src/features/store/index-repository.ts),
  [search provider](../../apps/api/src/features/store/search-provider.ts),
  [Discover](../../apps/api/src/features/store/discover.ts),
  [routes](../../apps/api/src/features/store/routes.ts) and
  [one package's routes](../../apps/api/src/features/store/listing-routes.ts)
- [Mini apps provider](../../apps/api/src/features/mini-apps/store-provider.ts) and
  [its listings](../../apps/api/src/features/mini-apps/store-listing.ts)
- [Plugins provider](../../apps/api/src/features/claude-plugins/provider.ts), its
  [Claude Code commands](../../apps/api/src/features/claude-plugins/cli.ts) and
  [listings](../../apps/api/src/features/claude-plugins/listing.ts)
- [Wiring](../../apps/api/src/bootstrap/store.ts)
- [Store UI](../../apps/ui/src/features/store/ui/StoreView.tsx)
- [Mini app store service](../../apps/api/src/features/mini-apps/store.ts)
- [Plugin sources](../../apps/api/src/features/claude-plugins/sources.ts) and
  [marketplace file](../../apps/api/src/features/claude-plugins/marketplace-file.ts)
