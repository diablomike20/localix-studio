/**
 * THE PROJECTS a person works in, and which one the workbench shows.
 *
 * The workbench is scoped by project: its file tree, editors, terminals, previews and language
 * servers all read the active project's folder. Chats are localixd's and live in the chat pane;
 * a chat's folder picks its project only when the chat asks Studio to open something
 * ({@link projectOfPath}).
 */
import { create } from 'zustand'

import { backendClient } from '@/shared/api/client'
import type { Project } from '@/shared/api/contracts'
import { recordProjectUse } from '@/shared/lib/projectMru'

export interface ProjectState {
  projects: Project[]
  /** Whether {@link projects} is an answer or still the empty initial value. */
  projectsLoaded: boolean
  /** Why the last read failed, until a read succeeds. */
  projectsError: string | null
  activeProjectId: string | null
  /** Reads the projects again; a failure is kept in {@link projectsError}, never thrown. */
  loadProjects: () => Promise<void>
  /** Takes a fresh list from the server (the `projects` resource sync), keeping the selection. */
  applyProjects: (projects: Project[]) => void
  selectProject: (id: string | null) => void
  createProject: (name: string, workingDir: string) => Promise<Project>
  deleteProject: (id: string) => Promise<void>
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  projects: [],
  projectsLoaded: false,
  projectsError: null,
  activeProjectId: null,
  async loadProjects() {
    try {
      get().applyProjects(await backendClient.listProjects())
    } catch (error) {
      set({ projectsError: error instanceof Error ? error.message : String(error) })
    }
  },
  applyProjects(projects) {
    const active = get().activeProjectId
    const stillThere = active !== null && projects.some((project) => project.id === active)
    set({
      projects,
      projectsLoaded: true,
      projectsError: null,
      activeProjectId: stillThere
        ? active
        : ((projects.find((project) => project.isDefault) ?? projects[0])?.id ?? null),
    })
  },
  selectProject(id) {
    set({ activeProjectId: id })
    // The project switcher lists the recent ones first.
    if (id !== null) recordProjectUse(id)
  },
  async createProject(name, workingDir) {
    const project = await backendClient.createProject(name, workingDir)
    set((state) => ({ projects: [...state.projects, project], activeProjectId: project.id }))
    return project
  },
  async deleteProject(id) {
    await backendClient.deleteProject(id)
    await get().loadProjects()
  },
}))

/**
 * The project whose folder holds `path` (the deepest one, when folders nest), or null. A chat
 * names files by absolute path; this is how Studio knows which project's editor opens them.
 */
export function projectOfPath(projects: readonly Project[], path: string): Project | null {
  let best: Project | null = null
  for (const project of projects) {
    const root = project.workingDir.replace(/\/+$/, '')
    if (path !== root && !path.startsWith(`${root}/`)) continue
    if (!best || root.length > best.workingDir.replace(/\/+$/, '').length) best = project
  }
  return best
}
