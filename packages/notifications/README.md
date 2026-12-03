# `@localixai/notifications`

`@localixai/notifications` is a private workspace package and is not intended for external
consumption. The Localix UI and API share its notification topics, categories, preferences and
interruption policy through it, without sharing presentation code.

## Consumers

The API validates journal rows against its topics and categories. The UI records facts in the server
notification journal, keeps a projection in each window, persists the interruption preference, and
asks the policy whether a row that opens live may raise a desktop banner.

## Entry points

| Entry point                | Contract                                                                                                                   |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `@localixai/notifications` | Exports topics, categories, the event, envelope, preference and context types, preference parsing, and the channel policy. |

Only the package root is exported. Source-file paths are not public subpath entry points.

## Limits

- The package marks durable or ephemeral intent but stores nothing. Hosts provide history,
  preference storage, and any supported interruption transports.
- Durable events reach an available history transport even when quiet, focused, or past their
  interruption TTL. Interruptive channels are selected for severity `error` or category
  `human-input`.

## Related guides

- [User notification controls](../../docs/features/notifications.md)
- [Journal and delivery contracts](../../docs/internals/subsystems/notifications.md)

## Source of truth

- [Root exports](src/index.ts)
- [Domain contracts](src/contracts.ts)
- [Channel policy](src/policy.ts)
