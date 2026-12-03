import { Suspense, type ComponentType, type ReactNode } from 'react'

import type { IconComponent, WorkItemAgentContext } from './contrib'
import type { MiniAppUiHost } from './host'

/**
 * The UI registration every project-table game makes: one board PER PROJECT (`scope: 'project'`)
 * — the project is the table, the agent working in it is the opponent. The host gives each project
 * its own tab, so opening the board in another project opens that project's and never moves this
 * one; the game's data is keyed by the project on the server. Beside the work item: the launcher in
 * the rail's overflow, and the anchor the game's tool opens, which resolves to the board of the
 * project it is followed from.
 *
 * Returns the mini app's `registerUi`, which registers once per host however often it is called.
 */
export function projectGameUi(game: {
  miniApp: string
  /** The work item's kind, `<app>:game`. */
  kind: string
  title: string
  /** The launcher's label: the title and what the game is. */
  label: string
  keywords: string[]
  Icon: IconComponent
  /** The board — usually `lazy`, so the game's code loads when a board first opens. */
  Workspace: ComponentType<{ active: boolean }>
  /** Shown while the board's code loads. */
  loading: ReactNode
  agentContext: WorkItemAgentContext
  /** Whether a URI is this game's board; any other URI is left to other anchors. */
  isBoardUri: (uri: string) => boolean
}): (host: MiniAppUiHost) => void {
  const { kind, title, Icon, Workspace } = game

  function GameBody({ visible }: { visible: boolean }) {
    return (
      <Suspense fallback={game.loading}>
        <Workspace active={visible} />
      </Suspense>
    )
  }

  const registeredHosts = new WeakSet<MiniAppUiHost>()
  return (host) => {
    if (registeredHosts.has(host)) return
    registeredHosts.add(host)
    host.workItems.register({
      kind,
      Component: GameBody,
      Icon,
      restorable: true,
      scope: 'project',
      agentContext: game.agentContext,
    })
    host.railViewlets.register({
      kind,
      title,
      label: game.label,
      defaultArea: 'overflow',
      keywords: game.keywords,
      Icon,
    })
    host.anchors.register({
      id: `${game.miniApp}:game-anchor`,
      namespaces: [game.miniApp],
      icons: { game: Icon },
      resolve: (uri) =>
        game.isBoardUri(uri) ? { kind: 'work-item', workKind: kind, id: kind, title } : null,
    })
  }
}
