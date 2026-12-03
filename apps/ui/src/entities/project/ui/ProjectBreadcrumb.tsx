import { useMemo } from 'react'
import { Folder, FolderPlus } from 'lucide-react'
import { BreadcrumbSelect, type BreadcrumbSelectItem } from '@localixai/kit/breadcrumb-select'
import { WorkbenchBreadcrumb } from '@localixai/kit/workbench-breadcrumb'

import { useRoutedNavigation } from '@/shared/hooks/useRoutedNavigation'
import { openProjectSwitcher } from '@/shared/lib/projectSwitcherBus'
import { useAddProjectFolder } from '../model/useAddProjectFolder'
import { useProjectStore } from '../model/store'

/**
 * The titlebar's path: the project the workbench shows, as one dropdown that switches it. "Add
 * project…" leads, because it is the only entry that is an action rather than a destination.
 *
 * `app`: the window is a standalone app (`shared/lib/standaloneApp.ts`); its name is the path and
 * no project switch is offered there.
 */
export function ProjectBreadcrumb({ app }: { app?: { name: string } } = {}) {
  const projects = useProjectStore((s) => s.projects)
  const nav = useRoutedNavigation()
  const addFolder = useAddProjectFolder()
  const current = projects.find((project) => project.id === nav.projectId) ?? null

  const items = useMemo<BreadcrumbSelectItem[]>(
    () => [
      {
        id: '__add_project__',
        label: 'Add project…',
        icon: <FolderPlus className="size-3.5" />,
        active: false,
        onSelect: () => void addFolder(),
      },
      ...projects.map((project) => ({
        id: project.id,
        label: project.name,
        icon: <Folder className="size-3.5" />,
        active: project.id === nav.projectId,
        onSelect: () => nav.switchProject(project.id),
      })),
    ],
    [projects, nav, addFolder],
  )

  return (
    <div data-tauri-drag-region className="flex min-w-0 items-center gap-1.5 overflow-hidden">
      <WorkbenchBreadcrumb aria-label="Project" dragRegion className="flex-1">
        <li className="flex min-w-0 shrink-0 items-center" aria-current="page">
          {app ? (
            <span data-tauri-drag-region className="max-w-[14rem] truncate px-1.5 text-text-soft">
              {app.name}
            </span>
          ) : (
            <BreadcrumbSelect
              label={current?.name ?? 'No project'}
              icon={<Folder className="size-3.5" />}
              items={items}
              onSearchAll={openProjectSwitcher}
              searchAllLabel="Search all projects…"
              ariaLabel="Switch project"
              ariaCurrent="page"
              className="max-w-[14rem] text-text-soft hover:text-foreground"
            />
          )}
        </li>
      </WorkbenchBreadcrumb>
    </div>
  )
}
