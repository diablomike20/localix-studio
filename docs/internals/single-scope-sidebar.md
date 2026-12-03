# Workspace scope

The workbench shows one project at a time. Use this contract when changing routed navigation, the
project switch, or which workspace a tab belongs to.

## Terminology

| Term              | Meaning                                                              | Boundary                                                  |
| ----------------- | -------------------------------------------------------------------- | --------------------------------------------------------- |
| Workspace scope   | One project id, named in the URL: `/project/:projectId/:section?`.   | Controls the rail, the tabs shown and project settings.   |
| Rail section      | The section open in the project: `files` or one a bundled view adds. | Part of the address, so a link names what it opens.       |
| Global grid scope | The reserved `@global` scope, for app-level tab kinds only.          | Settings, the Store; never a project's tab.               |
| Scope memory      | The project this window showed last, kept locally.                   | It seeds a cold launch; it does not replace the live URL. |

## What you can do

| Action                     | Mechanism                                                     | Boundary                                                  |
| -------------------------- | ------------------------------------------------------------- | --------------------------------------------------------- |
| Switch between projects    | **Switch project…** in the palette, or `mod+alt+p`.           | The switch navigates to the project's address.            |
| Open a rail section        | The rail; the section joins the address.                      | One section is open per project route.                    |
| Start where you left off   | The last project of this window is reopened on a cold launch. | A project that no longer exists falls back to a landing.  |
| Keep tabs apart by project | The grid shows the active project's tabs plus app-level tabs. | Tabs are stamped with their project when they are opened. |

## How it works

### Route to store

The URL is the source of truth for where the workbench is. Navigation helpers build addresses
through `shared/routing/routes.ts` only (`scopePath`), so a pattern change never drifts from the
strings scattered across the UI.

| Stage         | Mechanism                                                                       | Boundary                                                    |
| ------------- | ------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Landing       | The index (`/`) resolves to the last project, then the default, then the first. | With no project yet there is nothing to address.            |
| Route check   | `useProjectRoute()` replaces a route naming a project that is gone.             | The replacement is silent: nothing the person did is wrong. |
| Store follows | The project store selects the project the route names, one way.                 | UI handlers navigate; they do not select a project.         |
| Switching     | `switchProject()` writes the project's path and keeps the open rail section.    | Opening a section writes the same path with the section.    |

The location ledger (`shared/lib/locationLedger.ts`) is the one writer of the remembered project: it
follows the router, records each project route, and tells the desktop shell this window's route so
the shell saves it at once.

### Grid scope

A tab belongs to one project, named by its id; an app-level kind lives in `@global`. Every open
names its scope, and `resolveOpenScope` (`entities/workspace-grid/model/scope.ts`) stamps that
project, or `@global` for an app-level kind, and refuses a project kind that names none. The grid
uses the active project as `activeScope` for visibility only: project tabs are visible in their
project, tabs stamped `@global` are visible everywhere. A singleton tab of a project (the Browser,
Problems, Search) has one instance per project, so its fixed id is qualified by the project
(`tabIdInScope`). That grid scope is the same project the route names; chats run in `localixd` and
open as tabs in it.

## Configuration

### Routes

| Route pattern                   | Meaning                                |
| ------------------------------- | -------------------------------------- |
| `/project/:projectId/:section?` | One project workspace and a rail view. |
| `/`                             | Resolves to a project, then redirects. |

### Remembered state

| Storage key                 | Value                                          | Boundary                                          |
| --------------------------- | ---------------------------------------------- | ------------------------------------------------- |
| `localix_last_project`      | The project this window showed last.           | Per window; a second window has its own key.      |
| `localix_sidebar_open`      | Whether the left sidebar is open on desktop.   | A first run starts collapsed; mobile never opens. |
| `localix_editor_view_state` | Caret and top line, keyed by project and path. | LRU-capped; not an editor snapshot.               |

All storage helpers tolerate unavailable, corrupt, or partial local storage.

## Limits

- The URL is authoritative; the remembered project only chooses where an address-less launch lands.
- Workspace memories use browser local storage and do not synchronize between clients or machines.
- This design changes navigation and projection, not the server schema: a project is its stored row.

## Related guides

- [Sessions and projects](../features/sessions-and-projects.md)
- [Workspace](../features/workspace.md)

## Source of truth

- [Route grammar and builders](../../apps/ui/src/shared/routing/routes.ts)
- [Routed navigation](../../apps/ui/src/shared/hooks/useRoutedNavigation.ts)
- [Project route check](../../apps/ui/src/pages/workspace/model/useProjectRoute.ts)
- [Location ledger](../../apps/ui/src/shared/lib/locationLedger.ts)
- [Sidebar open state](../../apps/ui/src/pages/workspace/model/sidebarOpenState.ts)
- [Grid scope rule](../../apps/ui/src/entities/workspace-grid/model/scope.ts)
