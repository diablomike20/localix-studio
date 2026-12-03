import type { MiniAppUiHost } from '@localixai/mini-app-sdk/ui'

/**
 * Core owns the `page` namespace: its pages resolve as core UI URIs, so the anchor answers
 * nothing and only keeps a mini app from claiming the namespace.
 */
export function registerUi(host: MiniAppUiHost): void {
  host.anchors.register({
    id: 'workspace-views',
    namespaces: ['page'],
    resolve: () => null,
  })
}
