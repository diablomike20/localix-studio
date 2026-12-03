import { scopeKindOf } from '@/entities/workspace-grid/model'
import { inspector, type OpenWorkItemRequest } from '@/shared/lib/inspectorBus'
import { requireProject } from '@/shared/lib/pageProject'

/**
 * Open a view tab from a PAGE-level command (a rail button, a palette entry) in the chat the page
 * has open.
 *
 * The defect this stops: these opens named no chat, so the grid used to stamp the tab with
 * whichever chat was focused — and now that every session kind needs its chat named, they would
 * be refused silently. A page command acts on the open chat, given here explicitly; an app-level
 * kind belongs to no chat and needs none; a session kind with no chat open says so and opens
 * nothing.
 */
export function openPageWorkItem(
  projectId: string | null,
  request: Omit<OpenWorkItemRequest, 'scope'>,
): void {
  if (scopeKindOf(request.workKind) === 'global') {
    inspector.openWorkItem({ ...request, scope: null })
    return
  }
  const project = requireProject(projectId)
  if (project) inspector.openWorkItem({ ...request, scope: project })
}
