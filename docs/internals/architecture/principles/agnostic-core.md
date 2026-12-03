# Agnostic core

The Localix core knows its own model and the ports it needs, and nothing about which provider, UI
framework, transport or storage engine fulfils them. Those choices live in adapters at the edge and
are wired once in the composition root.

## Source

This note is a synthesis; it has no single external source. It rests on:

- [Clean Architecture](clean-architecture.md): dependencies point inward; inner rings declare
  interfaces that outer rings implement.
- [Hexagonal ports and adapters](hexagonal-ports-and-adapters.md): one port, many adapters; test the
  core with in-memory adapters.
- [Layering](layering.md): domain modules first; the domain does not depend on its data source.
- [Bounded context](bounded-context.md): one owner per model; translate at the edge.
- [Package principles](package-principles.md): stable, abstract packages at the bottom of an acyclic
  graph.

## What the sources say

Read together, the sources describe one property. Business rules sit at the centre and name only
abstractions. Every technology the system talks to is reached through a port the centre declares. An
adapter translates between that port and one technology, and swapping it must not change the centre.
The centre is the most depended-on and the most abstract part, so it must also be the most stable
and must not take part in dependency cycles.

For Localix, "the core" is the packages under `packages/` that name no app (`change-feed`, `store`,
`search`, `path-containment`, `uri`, `notifications` and the like) and the domain code of each API
feature. The kinds of technology it must not name are model providers, UI frameworks, transports and
storage engines.

## Rules we take

- Import no model provider SDK in the host at all: a model is reached through `localixd`, the ACP
  endpoint, and the person's own agent owns the provider (A3).
- Import no UI framework (`react`, `react-dom`) in a core package.
- Import no transport (`hono`, WebSocket servers) and no storage engine (`kysely`, `bun:sqlite`) in
  a core package; they belong to the routes and repositories of a feature (A5, A7).
- Choose concrete adapters only in `apps/api/src/bootstrap.ts` and `apps/api/src/bootstrap/*`.
- Reach the person's agent only through the `localixd` bridge (`apps/api/src/features/localixd`);
  consumers ask a port.

## How Localix applies it today

Providers: Studio holds no model client of its own. A3 (`scripts/architecture/package-rules.ts`)
reports an import of a provider SDK anywhere in the host, at a baseline of zero.

UI framework, transport, storage: the layer rules in `scripts/architecture/layer-rules.ts` and the
API rules in `scripts/architecture/api-rules.ts` keep Hono in routes and Kysely in repositories.
Composition happens in `apps/api/src/bootstrap/`. In the UI, platform access goes through
`apps/ui/src/shared/lib/platformCapabilities.ts`, and `kitBoundaryProblem` keeps `packages/kit`
independent of the apps that use it.

## Known gaps

- A2 (React, Hono, Kysely, `bun:sqlite` and `node:*` out of the core) has no check of its own; A3
  keeps provider SDKs out of the host and is at a baseline of zero. Checks read import text, so a
  dependency smuggled in through a re-export of a non-core package is caught only where that package
  itself is checked.
- Features outside the core still use `hono` in their routes and `kysely` in their repositories, by
  design: those are the edges where a transport and a storage engine belong (A5, A7).
- See [the architecture overview](../../architecture.md) and [the code map](../../code-map.md).
