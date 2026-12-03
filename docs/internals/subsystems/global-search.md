# Global search internals

Global search merges ranked hits from core services, enabled mini apps, and client-only navigation
indexes. Use this reference when adding a search domain, changing result activation, or tuning
grouping and pagination.

## Terminology

| Term           | Meaning                                                     | Boundary                                                           |
| -------------- | ----------------------------------------------------------- | ------------------------------------------------------------------ |
| Domain         | A stable provider id used for filtering and result grouping | One provider owns each registered id                               |
| Eager provider | Runs when a query has no explicit domain filter             | Registry waits at most 2.5 seconds; provider work is not cancelled |
| Lazy provider  | Runs only when its domain is selected                       | Default “All” search does not contact it                           |
| Aggregate view | Several domains grouped in registry order                   | Shows a capped preview per group                                   |
| Scoped view    | Exactly one backend domain with offset-cursor pagination    | Client-only scopes never call the backend                          |
| Activation URI | A result's `uri`, or its `id` when `uri` is absent          | Resolution belongs to the shared UI navigation registry            |

## What you can do

| Operation                    | Mechanism                                                                       | Boundary                                                           |
| ---------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Open quick search            | Run `mod+shift+f` to open the grouped command-dialog surface                    | The chord is user-remappable through the shared keybinding catalog |
| Keep a search tab open       | Open the global-search work item, or **Open in Search** in the palette          | It searches the project the tab opens in                           |
| Narrow a query               | Choose a scope or type a recognized prefix such as `f:` or `msg:`               | Unknown prefixes remain literal query text                         |
| Page one domain              | Select **Show all** and request 30-hit pages with an opaque offset cursor       | Pagination applies only to one backend domain                      |
| Open a result                | Resolve its canonical resource or UI URI through `invokeUi`                     | Write commands require a user-selected `commands` hit              |
| Contribute a mini app domain | Register a backend provider plus matching UI scope, icon, and activation anchor | The enabled mini app owns its lifecycle and must namespace its id  |

The [UI anchors](ui-anchors.md) page owns activation grammar. The
[workbench contribution](workbench-contributions.md) page owns mini app registration rules.

## How it works

```text
GlobalSearchPalette or GlobalSearchTab
  -> useGlobalSearch and SearchRequestCoordinator
  -> POST /rpc/search
  -> SearchService (runs the lexical strategy)
  -> SearchProviderRegistry parallel fan-out
  -> provider-local matches
  -> service grouping, sorting, and pagination
  -> browser merge with Settings, UI locations, and Commands
  -> shared URI activation
```

### Module contracts

| Module                                                                                                  | Mechanism and invariant                                                                                                                         | Failure when violated                                                            |
| ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [`search-provider.ts`](../../../packages/mini-app-sdk/src/backend/search-provider.ts)                   | Rejects duplicate ids, selects eager or named providers, stamps domains, caps hits, and reports provider failure or timeout as a domain problem | One provider can stall or mislabel the complete result set                       |
| [`boot/search.ts`](../../../apps/api/src/boot/search.ts)                                                | Registers core providers in display order and attaches the live mini app backend registry                                                       | Group order changes or a mini app's domain stops matching availability           |
| [`service.ts`](../../../apps/api/src/features/search/service.ts)                                        | Owns cross-provider sorting, grouped previews, totals, and single-domain pagination                                                             | Endpoint consumers can disagree about result shape or page boundaries            |
| [`contracts.ts`](../../../apps/api/src/features/search/contracts.ts)                                    | Requires non-empty text and caps the requested limit at 100                                                                                     | Unbounded or empty searches reach every selected provider                        |
| [`scopes.ts`](../../../apps/ui/src/features/search/model/scopes.ts)                                     | Maps known prefixes to backend or client-only domains and merges mini app scope atoms                                                           | UI filters can request an unregistered provider or hide a live mini app domain   |
| [`searchClient.ts`](../../../apps/ui/src/features/search/model/searchClient.ts)                         | Searches Settings, registered UI locations, and commands without server state                                                                   | Navigation-only results leak into backend contracts                              |
| [`searchRequestCoordinator.ts`](../../../apps/ui/src/features/search/model/searchRequestCoordinator.ts) | Aborts superseded fetches and allows one load-more request per current sequence                                                                 | Slow results overwrite a newer query or duplicate a page                         |
| [`activateSearch.ts`](../../../apps/ui/src/features/search/model/activateSearch.ts)                     | Uses registry-first URI activation and permits write intent only for selected command hits                                                      | Search becomes a second, inconsistent navigation table or widens write authority |

### Registered core domains

| Domain     | Data source and match fields                                                 | Boundary                                                    |
| ---------- | ---------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `projects` | Project name and working directory                                           | Eager; user-scoped project list                             |
| `files`    | File names and ripgrep content lines under the open project's folder         | Eager but returns no hits without a `projectId`             |
| `secrets`  | Vault key, label, and type metadata                                          | Eager; secret values are not read                           |
| `store`    | The Store's index: packages not installed, ranked by FTS5 words (`store.md`) | Eager; the palette shows five at most, below installed hits |

Chats are `localixd`'s and are searched in the chat itself, so there is no chat or message domain.
Enabled mini app backends register at runtime through `MiniAppBackendHost.setSearchRegistry`. Mini
app domains are whatever the enabled mini apps register: records, requests, containers or board
cards. Their owning mini apps define tier, matching, resource URI, and shutdown behavior; global
search only enforces the registry contract.

### Client-only domains

| Domain     | Index                                     | Activation boundary                                                    |
| ---------- | ----------------------------------------- | ---------------------------------------------------------------------- |
| `settings` | Static settings index                     | Opens the exact settings tab and anchor                                |
| `ui`       | Registered UI locations exposed to search | Opens only addressable descriptors                                     |
| `commands` | Live UI command registry                  | A selected action command may pass `allowWrite`; other domains may not |

The tab merges all three client domains. The palette also receives the live command registry. Both
surfaces use the same client-group builder and server hook.

### Partial results and request lifetime

Providers can return a plain hit array or `{ hits, problem }`. The registry preserves reported
problems, stamps their domain, and turns an exception or timeout into a problem with no hits from
that provider. The service includes `problems` only when that list is non-empty; other domains can
still return results.

The search tab renders one report for request and domain failures and owns its Event Center entry.
The transient palette renders the same findings without owning that entry. A failed HTTP request
blocks the results surface; a domain problem appears beside available results. Some providers still
catch failures internally and return an empty array, so absence of `problems` is not proof that
every underlying source was successfully searched.

The UI aborts obsolete requests and ignores late responses when a query or scope changes. The
provider port has no abort signal: the registry timeout bounds waiting, not the provider’s lifetime.
Load-more requests re-run the provider and append the returned slice. A failed page shows a toast
and keeps the earlier hits; domain problems from a later page are not merged into the primary
response’s findings.

## Configuration

| Control                | Current value      | Effect                                                  |
| ---------------------- | ------------------ | ------------------------------------------------------- |
| Endpoint               | `POST /rpc/search` | Accepts the shared `SearchRequest` contract             |
| Default group limit    | `6`                | Aggregate tab hits per backend group                    |
| Palette group limit    | `5`                | Aggregate palette hits per group                        |
| Scoped page size       | `30`               | Hits requested for each single-domain page              |
| Aggregate provider cap | `24`               | Maximum hits accepted from one provider before grouping |
| Scoped provider cap    | `200`              | Maximum searchable depth for one backend domain         |
| Provider timeout       | `2500` ms          | Returns no hits and a problem for a slow provider       |
| UI debounce            | `90` ms            | Delays the server fetch after query changes             |
| Default keybinding     | `mod+shift+f`      | Opens or closes the quick-search palette                |

Provider registration order is user-visible group order. Treat changes to
[`boot/search.ts`](../../../apps/api/src/boot/search.ts) as presentation changes as well as
composition changes.

## Limits

- The endpoint rejects a zero-length query, but does not trim whitespace. The UI trims queries and
  clears server results for a blank query instead of sending it.
- “All” selects eager providers only. Live or expensive mini app domains require their explicit
  scopes.
- Timeouts and uncaught provider errors are reported as domain problems. A disabled mini app is
  absent from the registry. An internally swallowed provider error can still look like no matches.
- The project id is interpreted by each provider; `allProjects` lifts the project filter for the
  domains that use it.
- File search needs a `projectId` and uses that project's folder.
- Aggregate totals are totals after provider caps, not counts of every possible source record.
- The offset cursor is opaque at the API boundary but currently encodes a numeric offset. Changing
  sort order between pages can move or repeat results.
- Every response names its strategy (`lexical`).

## Related guides

- [UI anchors](ui-anchors.md)
- [Workbench contributions](workbench-contributions.md)
- [Workspace](../../features/workspace.md)

## Source of truth

- [Registry and timeout](../../../packages/mini-app-sdk/src/backend/search-provider.ts) ·
  [search-provider.test.ts](../../../packages/mini-app-sdk/src/backend/search-provider.test.ts)
- [Service grouping and paging](../../../apps/api/src/features/search/service.ts) ·
  [service.test.ts](../../../apps/api/src/features/search/service.test.ts)
- [Core composition](../../../apps/api/src/boot/search.ts)
- [HTTP route](../../../apps/api/src/features/search/routes.ts)
- [Shared UI state](../../../apps/ui/src/features/search/model/useGlobalSearch.ts) ·
  [searchRequestCoordinator.test.ts](../../../apps/ui/src/features/search/model/searchRequestCoordinator.test.ts)
- [Request sequencing and aborts](../../../apps/ui/src/features/search/model/searchRequestCoordinator.ts)
- [Core providers](../../../apps/api/src/features/files/search-provider.ts) ·
  [projects](../../../apps/api/src/features/projects/search-provider.ts) ·
  [secrets](../../../apps/api/src/features/secrets/search-provider.ts) ·
  [store](../../../apps/api/src/features/store/search-provider.ts)
- [Search tab and palette](../../../apps/ui/src/features/search/ui/GlobalSearchTab.tsx) ·
  [GlobalSearchPalette.tsx](../../../apps/ui/src/features/search/ui/GlobalSearchPalette.tsx)
- [Client navigation indexes](../../../apps/ui/src/features/search/model/searchClient.ts) ·
  [searchClient.test.ts](../../../apps/ui/src/features/search/model/searchClient.test.ts)
