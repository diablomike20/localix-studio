/** Low-frequency read models shared by every workspace of one user. No payloads or secrets. */
export const REALTIME_RESOURCES = [
  'projects',
  'profile',
  'capabilities',
  // The installed mini apps: their list, settings and what each contributes.
  'mini-apps',
  'vault',
  'system',
  // The catalogs the mini app store reads.
  'mini-app-marketplaces',
  // The Store's listings across package kinds (`/rpc/store`): a job moved, an install or a
  // source changed.
  'store',
  // The sources the Store reads from (`/rpc/store/sources`): one was switched, read again, added,
  // removed or moved on its own. Not in `store`: sources are not in the index.
  'store-sources',
] as const

export type RealtimeResource = (typeof REALTIME_RESOURCES)[number]

export type ResourceChangedEvent = {
  type: 'resources.changed'
  resources: RealtimeResource[]
}
