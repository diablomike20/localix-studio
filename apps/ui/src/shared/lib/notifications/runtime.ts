import { backendClient } from '@/shared/api/client'
import { registerNotificationCommand } from './commandRegistry'
import { sendProblemToAgent } from './agentHandoff'

/** The commands the Event Center's rows can invoke, registered for the app's lifetime. */
export function startNotificationCommandHandlers(): () => void {
  const stop = [
    // A COMMAND, not a callback: a problem you come back to tomorrow is exactly when handing it
    // to the agent is most useful.
    registerNotificationCommand('send_to_agent', ({ entry }) => sendProblemToAgent(entry)),
    // A mini app that did not install or update: queue it again. The row names the app in
    // `requestId`; the store settles the row once the app is in (`producers/mini-app-installs`).
    registerNotificationCommand('mini_app_install', async ({ action }) => {
      if (action.requestId) await backendClient.installMiniApp(action.requestId)
    }),
  ]
  return () => stop.forEach((dispose) => dispose())
}
