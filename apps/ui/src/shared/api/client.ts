/**
 * The API's typed client: one object every surface reads through, spread from the per-feature
 * clients beside it. Chats are not here: they are localixd's, carried by the realtime socket's chat
 * frames (`features/chat`).
 */
import { filesApi } from './files-client'
import { WS_BASE_URL } from './internal'
import { lspApi } from './lspClient'
import { miniAppsApi } from './mini-apps-client'
import { projectsApi } from './projects-client'
import { systemApi } from './system-client'
import { terminalsApi } from './client/terminals'
import { userApi } from './user-client'

export { WS_BASE_URL }

export const backendClient = {
  ...miniAppsApi,
  ...systemApi,
  ...filesApi,
  ...terminalsApi,
  ...lspApi,
  ...projectsApi,
  ...userApi,
}
