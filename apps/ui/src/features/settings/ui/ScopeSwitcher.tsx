import { Plus } from 'lucide-react'
import type { MenuEntry } from '@localixai/mini-app-sdk/ui'
import type { Project } from '@/shared/api/contracts'
import { PROJECT_ICON, projectPresentation } from '@/shared/ui/projectPresentation'
import { HeaderPickMenu } from './HeaderPickMenu'

/** One project as a `selected` row, drawn from the shared project presentation. */
function projectEntry(
  project: Project | null,
  activeId: string | null,
  onSelect: (id: string) => void,
): MenuEntry {
  const id = project?.id ?? ''
  const { label, icon } = projectPresentation(project)
  return {
    id: `project:${id}`,
    label,
    icon,
    selected: id === activeId,
    onSelect: () => {
      if (id !== activeId) onSelect(id)
    },
  }
}

/**
 * Which project the Project tab shows — or a new one.
 *
 * The same quiet pick as every header menu: the empty case a disabled row that says so, and "New
 * project" an action row after the choices.
 */
export function ProjectScopeSelect({
  projects,
  activeId,
  onSelect,
  onCreate,
}: {
  projects: Project[]
  activeId: string | null
  onSelect: (id: string) => void
  onCreate: () => void
}) {
  const active = projects.find((p) => p.id === activeId)
  const entries: MenuEntry[] = [
    ...(projects.length > 0
      ? projects.map((entry) => projectEntry(entry, activeId, onSelect))
      : [{ id: 'empty', label: 'No projects yet', disabled: true, onSelect: () => {} }]),
    { separator: true },
    { id: 'new', label: 'New project', icon: Plus, onSelect: onCreate },
  ]
  return (
    <HeaderPickMenu
      label="Project"
      icon={PROJECT_ICON}
      text={active?.name ?? 'Select project'}
      entries={entries}
      align="start"
    />
  )
}
