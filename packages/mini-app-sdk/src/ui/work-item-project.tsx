import { createContext, useContext, type ReactNode } from 'react'

/**
 * The project a subtree BELONGS to. The workbench is scoped by project, so the host wraps every
 * tab's body in this provider with the project the tab was opened in; a view inside reads that one
 * and acts for it, never for another project kept open in another window.
 *
 * `null` outside a host provider and where no project is open. A view that needs a project says so
 * when it has none.
 */
const WorkItemProjectContext = createContext<string | null>(null)

export function WorkItemProjectProvider({
  projectId,
  children,
}: {
  projectId: string | null
  children: ReactNode
}) {
  return (
    <WorkItemProjectContext.Provider value={projectId}>{children}</WorkItemProjectContext.Provider>
  )
}

/** The project this work item belongs to, or null when there is none. */
export function useWorkItemProjectId(): string | null {
  return useContext(WorkItemProjectContext)
}
