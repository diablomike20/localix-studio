# UI virtualization

Localix mounts a bounded row window for file trees, tables, content search, diffs and the Store's
lists. This bounds mounted DOM rows while feature models retain paging, selection, navigation, and
follow state. A mini app that owns a gesture a window would break, such as a drag that counts
rendered cards, bounds its surface with a rendered cap instead.

**Boundary:** Virtualization changes rendering only. It does not cap retained data or replace server
paging.

## Contract

| Surface        | Mechanism                                                                                               | Boundary                                                                                           |
| -------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| File tree      | A flat `FileTreeRow[]` drives 24-pixel estimated rows, semantic navigation, and scroll-to-path          | Content search has its own renderer and virtualizer; the tree virtualizer is disabled in that mode |
| Content search | A flat `SearchRow[]` drives per-kind estimates and measured rows for folder, file, and match rows       | `useContentSearch` owns results, expansion, and replace preview; the virtualizer owns row geometry |
| Data tables    | `TableGrid` renders 30-pixel rows and requests another page near the loaded tail                        | The caller owns paging, sorting, editing, and the total row count                                  |
| Store lists    | `PagedList` windows the loaded rows of a shelf, search result or collection, two columns at a wide pane | The Store service owns the keyset paging; the list asks the next page near the end                 |
| Diff views     | One flat document of file, hunk and line rows with exact per-kind heights and a pinned-header overlay   | The document owns parsing and change runs; highlight and word marks run per mounted line           |

## How it works

### Row geometry

Each surface gives `@tanstack/react-virtual` a row count, scroll element, size estimate, and
overscan. The virtualizer sizes one relative spacer with `getTotalSize()` and positions the mounted
rows with absolute transforms. Changing collections provide domain keys: the tree uses its flat-row
key and the Store lists use the package's id. Content-search rows key on the node path, and match
rows qualify that with the match index so two hits on one line stay distinct. `TableGrid` uses the
loaded row index because pages append without reordering inside the grid.

Tables and Store rows keep fixed heights. The file tree measures its flat rows so inline edit and
status rows remain in the same layout model.

Content-search rows are genuinely variable-height, so `estimateSearchRowSize` seeds each row from
its kind — a folder or file header is one header line box, and a match row is its match line plus
every context line rendered inside it — and `measureElement` corrects each row once it mounts. A
fixed estimate would misplace the scrollbar as soon as context lines are switched on.

### Hidden work items and logical navigation

Warm workspace items remain mounted under `display: none`. `WorkItemVisibilityProvider` supplies
synchronous visibility (`useWorkItemVisible`) so a surface can stop measuring and polling before a
hidden item publishes zero-sized geometry.

The file tree computes arrow navigation, typeahead, selection, and reveal from the complete flat
model. Its range extractor keeps the active row and inline editor mounted when either falls outside
the normal virtual window.

### The Store's lists

A Store shelf, search result or collection is read by keyset cursor, a page at a time, and rendered
through `features/store/ui/PagedList`: a `@tanstack/react-virtual` window over the loaded rows, two
columns at a wide pane, one at a narrow one. The next page is asked when the window comes within a
screen of the end, so a shelf of thousands of plugins mounts about a screenful of rows. The scroller
reports its own size, so a test that renders it stubs `clientHeight` and `clientWidth`
(`apps/ui/src/testing/storeLayout.ts`).

## Configuration

These values are implementation constants, not Settings controls.

| Surface        | Estimate | Overscan | Additional policy                                                                    |
| -------------- | -------: | -------: | ------------------------------------------------------------------------------------ |
| File tree      |    24 px |  12 rows | Active and edit rows can be pinned outside the visible range                         |
| Content search | Per kind |  12 rows | 23 px header rows; 19 px match line plus 18 px per context line; measured            |
| Data tables    |    30 px |  16 rows | Requests another page within 12 rows of the loaded tail                              |
| Store lists    |    80 px |   6 rows | Asks the next page when the window comes within a screen of the end                  |
| Diff views     | Per kind |  16 rows | 20 px line, 24 px hunk, 28 px file rows, scaled by root font size; exact, unmeasured |

## Terminology

| Term               | Meaning in this subsystem                                                     |
| ------------------ | ----------------------------------------------------------------------------- |
| Logical collection | The rows currently available to the feature model, including unmounted rows   |
| Virtual row        | Geometry for one logical row, whether or not its DOM node is mounted          |
| Estimate           | Initial row size used before measurement or for a fixed-height surface        |
| Measurement        | Observed size of a mounted row, keyed for later reconciliation                |
| Overscan           | Rows mounted beyond the visible range to absorb nearby scrolling              |
| End anchoring      | Adjustment that preserves the tail or a visible keyed row as geometry changes |

## Limits

- The event journal is bounded by retention: `NOTIFICATIONS_CAP` (200) caps the store, the popover
  is behind a dynamic import, and 200 rows of that complexity mount about 5.4k DOM elements (counted
  in the DOM test environment) once per open. It is not virtualized.
  `NotificationCenter.bound.dom.test.tsx` pins the rendered row count to the cap, so raising the cap
  forces that decision to be made again.
- Diff rows are fixed-height and never wrap: a long line scrolls sideways instead. A line past
  10,000 characters mounts its first 10,000 and counts the rest.
- Offscreen rows do not exist in the DOM. Browser find and DOM queries cannot discover them unless
  the owning feature materializes the target from its logical model.
- The repository has deterministic model and DOM tests for current surfaces, but no committed
  browser performance benchmark. Do not attach a numeric speed or memory claim to virtualization.

## Related guides

- [Workspace](../features/workspace.md)
- [Architecture](architecture.md)

## Source of truth

- [Store lists](../../apps/ui/src/features/store/ui/PagedList.tsx)
- [Content-search flattening](../../apps/ui/src/features/inspector/ui/search/searchTreeRows.ts) ·
  [results geometry](../../apps/ui/src/features/inspector/ui/search/SearchResultsTree.tsx) ·
  [row renderer](../../apps/ui/src/features/inspector/ui/search/SearchTreeView.tsx)
- [File-tree flattening and rendering](../../apps/ui/src/features/inspector/ui/fileTreeRows.ts) ·
  [tree controller](../../apps/ui/src/features/inspector/ui/FileTreeSidebar.tsx) ·
  [row renderer](../../apps/ui/src/features/inspector/ui/FileTreeEntries.tsx)
- [Data tables](../../apps/ui/src/features/inspector/ui/table/TableGrid.tsx)
- [Event journal retention cap](../../apps/ui/src/shared/lib/notifications/core.ts)
- [Diff document](../../apps/ui/src/shared/ui/diff/document/diffDocument.ts) ·
  [row layout](../../apps/ui/src/shared/ui/diff/document/diffRows.ts) ·
  [pinned headers](../../apps/ui/src/shared/ui/diff/document/diffSticky.ts) ·
  [renderer](../../apps/ui/src/shared/ui/diff/VirtualDiff.tsx)
- [Warm-item visibility](../../packages/mini-app-sdk/src/ui/visibility.tsx)
- [Dependency versions](../../apps/ui/package.json) · [lockfile](../../bun.lock)
