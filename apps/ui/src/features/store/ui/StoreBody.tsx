import type { BrowsableComponentKind, Listing, PackageKind } from '@localixai/store'
import { SectionHeading } from '@localixai/kit/section-heading'
import {
  COMPONENT_LABELS,
  KIND_LABELS,
  LIBRARY_LABELS,
  capabilityLabel,
  inSentence,
} from '../model/presentation'
import type { StoreSection, StoreView } from '../model/navigation'
import { useStoreScope } from '../model/storeContext'
import { useDiscover } from '../model/useStoreData'
import { Discover, DiscoverSkeleton } from './Discover'
import { ListingsView } from './ListingsView'
import { PackageView } from './PackageView'
import { SearchResults } from './SearchResults'
import { StoreComponents } from './StoreComponents'
import { StoreLibrary } from './StoreLibrary'
import { StoreSources } from './StoreSources'
import { StoreBackButton } from './StoreBackButton'
import { StoreReadFailure } from './StoreReadFailure'

const KIND_NOTES: Partial<Record<PackageKind, string>> = {
  'mini-app': 'Screens and tools that work beside your chats. One you install appears in the rail.',
  plugin: 'Skills, agents, commands, hooks and servers, installed into Claude Code.',
}

const YOURS_NOTE =
  'What you made on this computer. What you installed from a source is under Installed.'

function DiscoverSection() {
  const store = useStoreScope()
  const discover = useDiscover(store.client, store.project?.id ?? null)
  if (!discover.data)
    return discover.error ? (
      <StoreReadFailure
        what="Discover"
        error={discover.error}
        onRetry={() => void discover.mutate()}
      />
    ) : (
      <DiscoverSkeleton />
    )
  return <Discover data={discover.data} />
}

/** What the Store shows for where it is: a search, a page over the section, or the section. */
export function StoreBody({
  section,
  query,
  view,
  backLabel,
  onBack,
  onAddSource,
}: {
  section: StoreSection
  query: string
  view: (StoreView & { listing?: Listing }) | undefined
  backLabel: string
  onBack: () => void
  onAddSource: () => void
}) {
  if (query) return <SearchResults query={query} />
  if (view?.type === 'listing')
    return (
      <PackageView
        reference={view.ref}
        listing={view.listing}
        focus={view.focus}
        tab={view.tab}
        backLabel={backLabel}
        onBack={onBack}
      />
    )
  if (view?.type === 'list')
    return (
      <div className="flex flex-col gap-3">
        <StoreBackButton label={backLabel} onBack={onBack} />
        <ListingsView
          title={view.title}
          subtitle={view.subtitle}
          query={view.query}
          refs={view.refs}
        />
      </div>
    )
  if (section === 'discover') return <DiscoverSection />
  if (section === 'sources') return <StoreSources onAdd={onAddSource} />
  if (section === 'installed' || section === 'updates')
    return (
      <div className="flex flex-col gap-6">
        <SectionHeading
          title={section === 'installed' ? 'Installed' : 'Updates'}
          description={
            section === 'installed'
              ? 'What you installed from a source, where and which version.'
              : undefined
          }
        />
        <StoreLibrary updates={section === 'updates'} />
      </div>
    )
  if (section === 'yours')
    return (
      <ListingsView
        title={LIBRARY_LABELS.yours.label}
        subtitle={YOURS_NOTE}
        query={{ shelf: section }}
      />
    )
  if (section.startsWith('capability:')) {
    const kind = section.slice(11) as BrowsableComponentKind
    return (
      <div className="flex flex-col gap-6">
        <SectionHeading
          title={capabilityLabel(kind)}
          description={`Every ${inSentence(COMPONENT_LABELS[kind].one)} a package adds. Getting one from a package gets the whole package.`}
        />
        <StoreComponents kind={kind} />
      </div>
    )
  }
  const kind = section.slice(8) as PackageKind
  return (
    <ListingsView
      title={KIND_LABELS[kind].many}
      subtitle={KIND_NOTES[kind]}
      query={{ shelf: section }}
    />
  )
}
