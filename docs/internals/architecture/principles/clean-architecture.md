# Clean Architecture

Clean Architecture arranges code in concentric rings and lets source dependencies point only toward
the centre. Localix uses it to keep the agent model and the engine loop free of the HTTP server, the
database, the UI and any model provider.

## Source

Robert C. Martin, "The Clean Architecture", The Clean Code Blog, 13 August 2012.
<https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html>

## What the source says

The article draws four rings. Entities hold business rules that would survive any single
application. Use cases hold application-specific rules and orchestrate entities. Interface adapters
convert data between the shape the use cases want and the shape a database, web framework or view
wants. Frameworks and drivers form the outer ring and are mostly glue. The number of rings is not
fixed; the direction is.

Martin's dependency rule is that "source code dependencies can only point inwards". An inner ring
does not name a function, class, variable or data format declared in an outer ring.

When control has to flow outward, for example from a use case to a presenter or a repository, the
inner ring declares an interface and the outer ring implements it. This is dependency inversion at
each boundary. Data that crosses a boundary travels as simple structures shaped for the inner ring,
never as database rows or framework objects.

## Rules we take

- Keep a core package (`packages/change-feed`, `packages/uri`) free of every app and of any relative
  path outside itself.
- Declare a port in the inner module when it needs an outer capability; implement it in an adapter
  and wire it in the composition root.
- Pass plain records across a port; do not pass Kysely rows, Hono contexts or provider SDK objects
  into a core package.
- Let a feature that a host asks state its own structural subset of the host's types instead of
  importing the host (`apps/api/src/features/host-boundaries.test.ts`).

## How Localix applies it today

The innermost ring is the packages that name no app: `packages/change-feed` (the notice and consumer
vocabulary), `packages/uri`, `packages/path-containment` and `packages/mini-app-sdk`'s contracts.
`scripts/check-architecture.mjs` reports an undeclared workspace import and a relative import from a
package into `apps/`; A1 refuses a package cycle.

The composition root, `apps/api/src/bootstrap.ts` with its phases in `apps/api/src/bootstrap/`,
selects concrete infrastructure, and A4 lets only it build another feature's repository or service.
`host-boundaries.test.ts` proves that `realtime`, `mini-apps` and `mcp-server` never import
`features/localixd`, the chat host, even as a type: the root hands them the host's functions.

## Known gaps

- The checker reads import text. It does not prove that data crossing a port is a plain structure.
- Kysely is confined to repository modules and migrations (A5), but a feature's service and its
  repository still live in the same feature and are wired by the composition root rather than behind
  a declared port in every case.
- See [the architecture overview](../../architecture.md) for the composition phases and
  [hexagonal ports and adapters](hexagonal-ports-and-adapters.md) for the port vocabulary.
