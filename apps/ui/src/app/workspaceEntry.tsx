import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { router } from './routing/router'
import { RootErrorBoundary } from './RootErrorBoundary'
import { applyPlatformDataset } from '@localixai/kit/environment'
import { standaloneApp, stampStandaloneAppDataset } from '@/shared/lib/standaloneApp'
import { installNativeContextMenu } from '@/shared/lib/nativeContextMenu'
import { installWindowChromeState } from '@/shared/lib/windowChrome'
import { installLocationLedger } from '@/shared/lib/locationLedger'
import { installFileDropGuard } from '@/shared/lib/fileDropGuard'
import { installQuitFlush } from '@/shared/lib/quitFlush'
import { isDesktop } from '@localixai/kit/environment'
import { provideMiniAppDesktopApps } from '@/shared/lib/miniAppDesktopApps'
import { standaloneDesktopApps } from '@/features/standalone-mini-apps'
import { tauriFrontendLog } from '@/shared/lib/tauri'
import './miniAppRuntime'
import { installMiniAppSharedModules } from './miniAppSharedModules'

// Before any mini app UI artifact is imported: they take React, the SDK and the kit from here.
installMiniAppSharedModules()

// First line of our own code to run. The shell stamps `setup entered` and
// `webview created`; this closes the gap between them and `shell.paint` by
// splitting it into "document + entry chunk arrived" and "React mounted".
// Measured on the packaged build, webview→paint is ~1.5s — by far the largest
// remaining span in a launch, and it was previously one opaque block.
tauriFrontendLog(
  'startup',
  `entry.script epochMs=${Date.now()} docStart=${window.__LOCALIX_DOC_START ?? 0}`,
)
// Re-apply the persisted mini app color theme (an overlay on the appearance) before first paint.
// Stamp data-os / data-desktop on <html> so CSS can key native-feel styling off
// the platform (native scrollbars, font stacks, chrome) before first paint.
applyPlatformDataset()
// A mini app installed as its own Mac app draws on the same glass as the macOS workspace.
stampStandaloneAppDataset()
// Native-app chrome: suppress the browser's right-click menu in the desktop shell
// (kept over editable fields + selections). No-op in a plain browser.
installNativeContextMenu(isDesktop || standaloneApp() !== null)
// Desktop window-chrome state: stamp data-window-inactive / data-fullscreen on
// <html> so the custom titlebar dims when unfocused and drops the traffic-light
// padding in native fullscreen. No-op in a plain browser.
installWindowChromeState()
// The one writer of where the person is: launch restore, per-project memory, desktop route.
installLocationLedger(router)
// OS-file drop handling (web + desktop, HTML5-based): the window guard stops a
// stray drop from navigating to a bare file:// view and routes it via
// fileDropRouter — on DESKTOP the real path is recovered from the drag
// pasteboard (`dragged_paths`) so files open EDITABLE in place and folders open
// as a project; on the WEB it opens a read-only media viewer. A drop on the
// chat is the chat's own. The desktop shell
// keeps Tauri's native drag-drop DISABLED (lib.rs) so these DOM events fire.
installFileDropGuard()
// Before anything registers a pending write: quit (the shell's before-quit handshake) and
// pagehide run every registered flush, so a debounced write is never lost with the page.
installQuitFlush()
// The store offers a mini app's desktop app through this port, without importing the feature.
provideMiniAppDesktopApps(standaloneDesktopApps)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootErrorBoundary>
      <App />
    </RootErrorBoundary>
  </StrictMode>,
)
