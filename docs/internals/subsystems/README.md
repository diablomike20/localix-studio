# Subsystem notes

These pages record implementation contracts and failure boundaries for individual Localix
subsystems. Read the matching note before changing that subsystem; user-facing behavior remains in
the linked feature guides.

| Subsystem                                             | Contract                                                                             |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------ |
| [Global search](global-search.md)                     | Search domains, ranking, navigation, and result limits                               |
| [Change feed](change-feed.md)                         | Typed change notices, consumer cursors, cascades and the shared writer               |
| [Notifications](notifications.md)                     | Notification policy, delivery channels, and interruption state                       |
| [Notification problems](notification-problems.md)     | Standing conditions, request traces, duplicate suppression, and mini app attribution |
| [UI anchors and locations](ui-anchors.md)             | Stable UI targets for navigation and contributed surfaces                            |
| [Workbench contributions](workbench-contributions.md) | Mini app workbench registration, routing, and enablement                             |

## Related guides

- [Documentation index](../../README.md)
- [Architecture](../architecture.md)
- [Contributing](../contributing.md)
