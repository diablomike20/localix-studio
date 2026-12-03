import { useMemo } from 'react'
import { useProjectStore } from '@/entities/project'
import { storeApi } from '@/shared/api/store-client'
import { useUiNavigation } from '@/shared/hooks/useUiNavigation'
import type { StoreTarget } from '@/shared/lib/openStore'
import { useStoreInstallExtras } from '@/shared/lib/storeInstallExtra'
import { navigateUi } from '@/shared/lib/uiNavigation'
import { StoreView } from './StoreView'

/**
 * The Store's tab: the Store over `/rpc/store`, for the project open beside it, with the install
 * extras other features provide, and addresses — an installed package, a provider's settings —
 * opened through the app's navigation.
 */
export function StorePage({ target }: { target?: StoreTarget }) {
  const extras = useStoreInstallExtras()
  // Open puts a mini app's screen in the project on screen, as a rail button does.
  const projectId = useProjectStore((s) => s.activeProjectId)
  const navigation = useUiNavigation({ projectId })
  const projectName = useProjectStore(
    (s) => s.projects.find((candidate) => candidate.id === projectId)?.name,
  )
  const project = useMemo(
    () =>
      projectId !== null && projectName !== undefined ? { id: projectId, name: projectName } : null,
    [projectId, projectName],
  )
  return (
    <div className="@container h-full min-h-0">
      <StoreView
        client={storeApi}
        target={target}
        extras={extras}
        project={project}
        onNavigate={(uri) => void navigateUi(uri, navigation)}
      />
    </div>
  )
}
