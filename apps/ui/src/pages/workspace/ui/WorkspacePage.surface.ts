import { defineContextualUiSurface } from '@localixai/mini-app-sdk/ui'

export default defineContextualUiSurface({
  id: 'context.routes.workspace-page',
  title: 'Workspace route page',
  surface: 'page',
  effect: 'read',
  exposure: {},
  reason: 'Addressed by the application router with project and section path state.',
})
