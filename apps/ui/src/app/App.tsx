import { RouterProvider } from 'react-router/dom'
import { router } from '@/app/routing/router'
import { FileDropOverlay } from '@/shared/ui/FileDropOverlay'
import { useDeepLinks } from '@/shared/hooks/useDeepLinks'
import { useNativeMenu } from '@/shared/hooks/useNativeMenu'
import { useDockProjects } from '@/entities/project'
import { ActionRegistryProvider } from '@/shared/lib/actions'
import { TooltipProvider } from '@localixai/kit/tooltip'

export default function App() {
  useDeepLinks()
  useNativeMenu()
  useDockProjects()
  return (
    <TooltipProvider>
      <ActionRegistryProvider>
        <RouterProvider router={router} />
        <FileDropOverlay />
      </ActionRegistryProvider>
    </TooltipProvider>
  )
}
