import { useState } from 'react'
import { TabPanel, useTabPanelIds } from '@localixai/kit/tabs'
import { usePreviewStore, type PreviewEntry } from '../model/previewStore'
import {
  NATIVE_PAGES,
  addressDestination,
  browserEngine,
  isLocalBrowserUrl,
} from '../model/browserUrl'
import { openPreviewFromClick } from '../model/openPreview'
import { BrowserHistoryTab } from './BrowserHistoryTab'
import { BrowserNewTab } from './BrowserNewTab'
import { BrowserTabStrip, NEW_TAB_ID } from './BrowserTabStrip'
import { NativeBrowserTab } from './NativeBrowserTab'
import { PreviewTab } from './PreviewTab'

const EMPTY: PreviewEntry[] = []

/** The Browser work item: its tab strip over the selected tab's page, in that page's engine. */
export function BrowserWorkspace({
  projectId,
  active: bodyActive = true,
}: {
  projectId: string
  active?: boolean
}) {
  // This chat's strip only: another chat's pages belong to that chat's Browser.
  const tabs = usePreviewStore((s) => s.previewTabsByProject[projectId]) ?? EMPTY
  const active = usePreviewStore((s) => s.previewByProject[projectId])
  const setActivePreview = usePreviewStore((s) => s.setActivePreview)
  const openBrowserTab = usePreviewStore((s) => s.openBrowserTab)
  const openBrowserHistory = usePreviewStore((s) => s.openBrowserHistory)
  const updateBrowserTab = usePreviewStore((s) => s.updateBrowserTab)
  const tabIds = useTabPanelIds('browser')
  const [newTab, setNewTab] = useState(false)

  // Where an address gets a new tab: a local one as a dev preview, resolved by the server so its
  // probe and dev-server recovery come with it; any other as a native browser page. The new-tab
  // page, the history list and every tab's address bar (for an address its engine does not
  // serve) all open through here.
  const open = (url: string) => {
    if (isLocalBrowserUrl(url)) {
      openPreviewFromClick(projectId, url)
    } else {
      openBrowserTab(projectId, url)
    }
    setNewTab(false)
  }
  const openHistory = () => {
    openBrowserHistory(projectId)
    setNewTab(false)
  }

  const current =
    active && tabs.some((tab) => tab.previewId === active.previewId)
      ? active
      : tabs[tabs.length - 1]

  const pageActive = bodyActive && !newTab
  const engine = current ? browserEngine(current) : null
  const page =
    current &&
    (engine === 'history' ? (
      <BrowserHistoryTab onOpen={open} />
    ) : engine === 'native' ? (
      <NativeBrowserTab
        key={current.previewId}
        projectId={projectId}
        tab={current}
        active={pageActive}
        onOpenElsewhere={open}
      />
    ) : (
      <PreviewTab
        key={`${current.previewId}:${current.version}`}
        previewId={current.previewId}
        viewport={current.viewport}
        active={pageActive}
        url={current.url}
        version={current.version}
        projectId={projectId}
        servedFile={current.servedFile}
        rootDir={current.rootDir}
        frameBlocked={current.frameBlocked}
        onNavigate={(next) => {
          if (addressDestination(current, next) === 'here') openPreviewFromClick(projectId, next)
          else open(next)
        }}
        // The desktop's native page shows a local server at its own origin, where an OAuth
        // provider, a cookie session and an origin check work as in a browser (the proxy is
        // another origin, and the frame a third-party context of the app's window).
        onOpenDirect={
          NATIVE_PAGES
            ? () => updateBrowserTab(projectId, current.previewId, { nativePage: true })
            : undefined
        }
      />
    ))

  const newTabOpen = newTab || !current
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
      <BrowserTabStrip
        projectId={projectId}
        tabs={tabs}
        activeId={current?.previewId ?? null}
        newTabOpen={newTabOpen}
        tabIds={tabIds}
        onSelect={(previewId) => {
          setNewTab(false)
          setActivePreview(projectId, previewId)
        }}
        onNewTab={() => setNewTab(true)}
        onCloseNewTab={current ? () => setNewTab(false) : undefined}
        onOpenHistory={openHistory}
      />
      {newTabOpen ? (
        <TabPanel
          id={tabIds.panelId(NEW_TAB_ID)}
          aria-labelledby={tabIds.tabId(NEW_TAB_ID)}
          active
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          <BrowserNewTab onOpen={open} onOpenHistory={openHistory} />
        </TabPanel>
      ) : (
        <TabPanel
          id={tabIds.panelId(current.previewId)}
          data-browser-page-id={current.previewId}
          aria-labelledby={tabIds.tabId(current.previewId)}
          active
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden"
        >
          {page}
        </TabPanel>
      )}
    </div>
  )
}
