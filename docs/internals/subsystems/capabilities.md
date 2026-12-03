# Capabilities internals

A capability rule says whether a mini app may run. Read this before adding a capability kind,
changing a trust class, or wiring a new consumer of availability. The code is in
`apps/api/src/features/capabilities/` and `apps/api/src/features/ext/trust.ts`.

## Terminology

| Term        | Meaning                                                             | Boundary                                                  |
| ----------- | ------------------------------------------------------------------- | --------------------------------------------------------- |
| Rule        | `action`, `resource` and `effect`: one row of one ordered list      | Both fields accept `*` wildcards.                         |
| Action      | A capability's kind and name: `mini-app:tasks`, `mini-app:*`        | The prefix is the kind (`ACTION_PREFIX` in `resolve.ts`). |
| Effect      | `allow`, `ask` or `deny`                                            | No strictness order: nothing composes.                    |
| Trust class | `bundled` or `untrusted`: what an artifact is, read before any rule | A fact, not a decision (`ext/trust.ts`).                  |

## How it works

### One list, and the last match wins

The rules are one ordered list from general to specific, and the last row that matches decides.
There is no chain of scopes and no composition. "Everything of a kind is off, except this one" is
two rows: `mini-app:* * deny`, then `mini-app:tasks * allow`. `rule-repository.ts` stores the list
and `rule-changes.ts` applies a change to it; `revision.ts` gives every consumer one revision to
compare, so a settings screen and a run cannot disagree.

### Trust is a fact about the artifact

A trust class is carried into the rule's `resource` slot, so `mini-app:* untrusted ask` is an
ordinary row a person can read, write and delete, and `mini-app:kanban * allow` is the ordinary row
that answers over it.

`untrusted` is the hard boundary: a folder that appeared where mini apps live is not a decision
anybody made, so every mini app is `untrusted` (Localix ships none: X5). `bundled` is what ships
with the application and runs unless a rule says otherwise.

When no rule mentions an artifact, `trustFallback` answers: `allow` for `bundled`, `ask` for the
`untrusted` one. The honest default for something the person installed is to put the question to
them, not to fail silently.

## Limits

- A rule decides whether a capability is available. Whether your own agent asks before it acts is
  your agent's setting, not a rule here.
- A trust class is a fact read at the moment of the question; changing the folder an artifact came
  from changes its class, not the rows.

## Related guides

- [Mini apps](../../features/mini-apps.md)
- [Plugins and mini apps](../plugins-and-mini-apps.md)
- [Change feed](change-feed.md)

## Source of truth

- [Resolver](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/capabilities/resolve.ts)
- [Rule shape and evaluation](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/capabilities/capability-rule.ts)
- [Trust classes](https://github.com/localixai/localix-studio/blob/main/apps/api/src/features/ext/trust.ts)
