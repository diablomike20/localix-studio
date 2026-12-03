import { useEffect, useRef, useSyncExternalStore } from 'react'

import { railViewletRegistry } from '@/shared/contrib/uiContrib'
import {
  miniAppActivationVersion,
  subscribeMiniAppActivation,
} from '@/shared/contrib/miniAppActivation'
import { ensureStandaloneAppProject } from '@/shared/lib/standaloneAppProject'
import { toast } from '@/shared/lib/notify'
import { postToStandaloneApp, type StandaloneAppContext } from '@/shared/lib/standaloneApp'
import type { ResolvedTheme } from '@/shared/theme/useTheme'
import { openPageWorkItem } from './openPageWorkItem'
import {
  reportStandaloneAppAvailable,
  reportStandaloneAppUnavailable,
} from './standaloneAppProblem'

interface StandaloneAppOptions {
  enabledMiniAppNames: ReadonlySet<string> | null
  projectId: string | null
  switchProject: (id: string) => void
  resolvedTheme: ResolvedTheme
}

/**
 * A mini app installed as its own app: its window is the workbench of the app's own project, with
 * the app's screen open. The screen is the rail entry the app contributes, opened once when its
 * UI has loaded; closing it after that is the person's choice.
 */
export function useStandaloneApp(
  app: StandaloneAppContext | null,
  { enabledMiniAppNames, projectId, switchProject, resolvedTheme }: StandaloneAppOptions,
): void {
  useEffect(() => {
    if (!app) return
    let live = true
    ensureStandaloneAppProject(app.projectDir, app.name)
      .then((project) => {
        if (live && project !== projectId) switchProject(project)
      })
      .catch(() => {
        if (live) toast.error(`Could not open ${app.name}`)
      })
    return () => {
      live = false
    }
    // The app's project is resolved once per window.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [app])

  const activation = useSyncExternalStore(subscribeMiniAppActivation, miniAppActivationVersion)
  const opened = useRef(false)
  useEffect(() => {
    if (!app || !projectId || opened.current) return
    void activation
    const screen = railViewletRegistry.list().find((viewlet) => viewlet.miniAppName === app.miniApp)
    if (!screen) return
    opened.current = true
    openPageWorkItem(projectId, { workKind: screen.kind, id: screen.kind, title: screen.title })
  }, [app, projectId, activation])

  // A mini app turned off or removed in Localix leaves the app with only its chat: one standing
  // problem while that lasts, settled when the mini app is back.
  const available = app && enabledMiniAppNames ? enabledMiniAppNames.has(app.miniApp) : null
  useEffect(() => {
    if (!app || available === null) return
    if (available) reportStandaloneAppAvailable(app)
    else reportStandaloneAppUnavailable(app)
  }, [app, available])

  useEffect(() => {
    if (app) postToStandaloneApp({ type: 'theme', dark: resolvedTheme === 'dark' })
  }, [app, resolvedTheme])
}
