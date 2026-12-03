import { useEffect } from 'react'
import { terminal as terminalBus } from '@/shared/lib/terminalBus'
import { revealOrCreateTerminal, revealTerminal } from '@/features/terminal/model/terminalTabs'
import { useEventFocusStore, type EventFocusRequest } from '@/shared/lib/eventFocusBus'

export function terminalEventFocusTarget(
  request: EventFocusRequest | null,
  projectId: string | null,
): { terminalId: string; projectId: string } | null {
  return request?.resourceKind === 'terminal' && request.projectId === projectId
    ? { terminalId: request.resourceId, projectId: request.projectId }
    : null
}

/**
 * Wires the terminalBus openers to the grid's terminal tabs, so code blocks and mini apps
 * drive terminals the same way. Each terminal is a grid WorkItem (see terminalTabs): a deleted
 * project's terminals are freed by the grid's closeScope, and reload reattaches the restored
 * tabs to their surviving backend PTYs.
 */
export function useTerminalBusWiring(opts: { projectId: string | null }): void {
  const { projectId } = opts

  // Let a surface reveal a terminal (terminalBus.run → open/focus one) in the project the bus
  // names, not the one on screen.
  useEffect(() => terminalBus.setOpener((projectId) => revealOrCreateTerminal(projectId)), [])

  // Event Center resource deep-link → exact PTY. The request survives navigation; once its
  // project is the one on screen this feature consumes only the resource kind it owns.
  useEffect(() => {
    const revealPending = () => {
      const focus = useEventFocusStore.getState()
      const target = terminalEventFocusTarget(focus.pending, projectId)
      if (!target || !focus.pending) return
      revealTerminal(target)
      const token = focus.pending.token
      focus.consume(token)
      focus.clearActive(token)
    }
    revealPending()
    return useEventFocusStore.subscribe((state, previous) => {
      if (state.sequence !== previous.sequence) revealPending()
    })
  }, [projectId])
}
