import { createHashRouter, type RouteObject } from 'react-router'
import { WorkspacePage } from '@/pages/workspace'
import { GridPreviewPage } from '@/pages/grid-preview'
import { RootLayout } from '../RootLayout'
import { RouteErrorBoundary } from './RouteErrorBoundary'
import { ROUTE_PATTERNS } from '@/shared/routing/routes'

// The workspace shell is monolithic: Settings, the Store and mini app views are panels inside
// WorkspacePage, not pages of their own. Every route renders the same element under the shared
// layout Outlet, so React keeps it mounted across navigations, while `useParams` exposes the
// project and the open section.
const workspaceElement = <WorkspacePage />

// Dev-only kit gallery (every primitive and surface in every state, for visual review and the
// surface captures). `lazy` keeps it out of the production bundle entirely: the branch is dead
// there and the import never resolves.
const devRoutes: RouteObject[] = import.meta.env.DEV
  ? [
      {
        path: 'kit-gallery',
        lazy: async () => ({ Component: (await import('@/pages/kit-gallery')).KitGalleryPage }),
      },
    ]
  : []

export const router = createHashRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteErrorBoundary />,
    children: [
      { path: ROUTE_PATTERNS.index, element: workspaceElement },
      // Dev-only harness for the editor grid (Phase 3) — listed before catchAll.
      { path: 'grid-preview', element: <GridPreviewPage /> },
      ...devRoutes,
      { path: ROUTE_PATTERNS.project, element: workspaceElement },
      { path: ROUTE_PATTERNS.catchAll, element: workspaceElement },
    ],
  },
])
