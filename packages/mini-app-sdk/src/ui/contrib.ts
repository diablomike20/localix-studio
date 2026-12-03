import type { ComponentType, LazyExoticComponent } from 'react'
import type { MiniAppCategory } from '../manifest'

/**
 * Workbench UI contribution contracts. The host (`apps/ui`) implements the open
 * registries these describe; a mini app's `ui/register.tsx` receives them through
 * the {@link MiniAppUiHost} argument and registers its WorkItem kinds, rail
 * sections/viewlets, search domain, resource icons, and file editors.
 */

/** Any icon component the host can render with a className (Lucide icons qualify). */
export type IconComponent = ComponentType<{ className?: string }>

/** Host-assigned owner for a bundled mini app contribution. Mini app code never sets it. */
export interface MiniAppOwnedContribution {
  miniAppName?: string
}

/** Minimal shape the per-kind hooks below read off a work item — kept structural so
 *  this contract never imports the host's `workspace-grid` feature (the editor-grid
 *  passes a real `WorkItem`, a superset). */
export interface WorkItemLike {
  kind: string
  id: string
  title: string
  /** Host-assigned workspace scope; opaque to the mini app. */
  scope?: string
  payload?: Record<string, unknown>
}

/**
 * Stable agent-facing guidance for a contributed work item.
 *
 * This is deliberately metadata rather than a chat implementation hook: the host
 * turns it into ambient context whenever the work item is open, including while
 * its component is loading or has no resource snapshot to publish yet.
 */
export interface WorkItemAgentContext {
  /** Short explanation of what the user can inspect or change on this surface. */
  description?: string
  /** Exact agent tools that are useful from this surface (without prose or arguments). */
  tools?: readonly string[]
  /** One to three concrete, ordered suggestions for continuing from this surface. */
  nextSteps?: readonly string[]
}

export interface WorkItemKindContribution extends MiniAppOwnedContribution {
  /** The contributed `WorkItemKind` string (a registered subsystem tab kind). */
  kind: string
  /** Grid tab component; may be lazy. Rendered by the editor-grid registry.
   *  `any` is deliberate at this seam: contributions take a SUBSET of the standard
   *  WorkItemBody props ({ item }, or { item, visible, focused, resolvedTheme }), and
   *  contravariance rejects every honest common type for both sides. */
  // oxlint-disable-next-line typescript/no-explicit-any
  Component: ComponentType<any> | LazyExoticComponent<any>
  /** Tab / work-item icon. */
  Icon: IconComponent
  /** Whether the work item is restored across reloads. */
  restorable?: boolean
  /**
   * Placement scope. Omitted = 'project': the tab belongs to the project it was opened in.
   * 'global' is only for an APP-LEVEL surface that reads no project at all — it is the same tab in
   * every project and `useWorkItemProjectId()` is null inside it, so a kind that acts for a
   * project (opens its files, calls a backend for it) must be 'project'.
   */
  scope?: 'global' | 'project'
  /**
   * Optional text-color class for this kind's tab-strip icon, derived from the item
   * (e.g. a database connection's color tag).
   */
  iconTint?: (item: WorkItemLike) => string | null | undefined
  /**
   * Agent-facing ambient guidance retained for the whole lifetime of an open tab.
   * A function may specialize the guidance from the work item's opaque payload.
   */
  agentContext?: WorkItemAgentContext | ((item: WorkItemLike) => WorkItemAgentContext)
  /**
   * Optional "sibling group" key: when a NEW tab of this kind opens and other tabs share
   * the returned key (by id === key or id starts with `key:`), the grid numbers it
   * ("name", "name 2", …). Return null to opt out.
   */
  siblingGroupKey?: (item: WorkItemLike) => string | null
  /**
   * Which of the workspace's two default areas this kind opens into.
   *
   * Contributions land in the primary `editor` area unless they say otherwise, which is right for
   * a document-shaped surface and wrong for a conversation-shaped one: chats stack in the `aux`
   * side panel, so a transcript that opened center stage read as "somewhere else" no matter how
   * faithfully it rendered. Declaring it here keeps core from having to recognise any particular
   * mini app's kind.
   *
   * The user's own arrangement always wins — this only decides where a kind lands the first time.
   */
  placement?: 'editor' | 'aux'
}

export interface RailSectionContribution extends MiniAppOwnedContribution {
  /** The rail section id — also this subsystem's `SectionId` in the URL surface. */
  id: string
  title: string
  Icon: IconComponent
  /** Sidebar component rendered when the rail section is active (same seam rationale
   *  as `Component` above). */
  // oxlint-disable-next-line typescript/no-explicit-any
  Sidebar: ComponentType<any>
  /** Optional command-palette label (e.g. 'Show Docker'). When set, the host generates
   *  a generic `view.<id>` "Show …" palette command from this contribution. */
  paletteLabel?: string
  /** Search keywords for the generated palette command. */
  keywords?: string[]
  /** Optional always-mounted, render-null lifecycle component for the subsystem
   *  (e.g. tearing down resources when a tab closes). The host renders one instance
   *  of each contributed `Mount` at composition. */
  Mount?: ComponentType
}

/**
 * A rail VIEWLET (distinct from a rail SECTION): a single rail BUTTON that opens —
 * or, when its tab is focused, toggles closed — a GLOBAL singleton editor-grid tab
 * of the given WorkItemKind. A viewlet may also carry an always-mounted `Mount`
 * (e.g. a client-side data publisher feeding its tab).
 */
export interface RailViewletContribution extends MiniAppOwnedContribution {
  /**
   * Category for a built-in tool in the rail catalog; mini app owners use their manifest category.
   */
  toolCategory?: MiniAppCategory
  /** The GLOBAL singleton `WorkItemKind` this button opens (also its stable tab id). */
  kind: string
  Icon: IconComponent
  /** Rail-button tooltip. */
  label: string
  /** Tab title shown when the viewlet opens. */
  title: string
  /** Where the rail button seeds before the user customizes the rail. */
  defaultArea: 'bar' | 'overflow'
  /** Optional keybinding id whose live chord annotates the rail tooltip. */
  chordId?: string
  /** Search keywords for the generated `view.<kind>` "Open …" palette command. */
  keywords?: string[]
  /** Optional always-mounted, render-null lifecycle component (e.g. the publisher
   *  that feeds this viewlet's tab). The host renders one instance at composition. */
  Mount?: ComponentType
}

/**
 * A component the host mounts INSIDE one of its own composed surfaces — a named hole in a host
 * layout rather than a whole tab.
 *
 * At most ONE contribution wins per slot, and the host keeps the first: a slot is a single
 * physical position in a layout, so two providers cannot both occupy it and a silent race for it
 * would be worse than a documented winner.
 */
export interface WorkItemSlotContribution extends MiniAppOwnedContribution {
  /**
   * The host slot being filled, `<area>.<name>` by convention (`diff.interactive`,
   * `diff.provenance`). The host defines the vocabulary; an unknown slot renders nothing.
   */
  slot: string
  /** Rendered in the slot. Props come from whichever host surface owns it.
   *  `any` for the same contravariance reason WorkItemKindContribution documents above. */
  // oxlint-disable-next-line typescript/no-explicit-any
  Component: ComponentType<any>
}

/**
 * A component mounted for the OPEN PROJECT at a named place in the workbench: a background poller,
 * a breadcrumb action.
 *
 * Unlike a slot, EVERY contribution to a surface renders: these are additive (two mini apps may
 * both want a breadcrumb action), and the host keys them by owning mini app so ordering stays
 * stable across reloads. A surface mounts only while a project is open, so it always has one.
 */
export interface ProjectSurfaceProps {
  /** The project the workbench is scoped to; a surface acts for this one, there is no other. */
  projectId: string
}

/**
 * Where a project surface mounts: `workspace.background` renders nothing visible (a poller, a
 * watcher), `breadcrumb.trailing` sits after the workbench breadcrumb.
 */
export type ProjectSurface = 'workspace.background' | 'breadcrumb.trailing'

export interface ProjectSurfaceContribution extends MiniAppOwnedContribution {
  surface: ProjectSurface
  /** Mounted for as long as the project stays open, keyed by the owning mini app. */
  Component: ComponentType<ProjectSurfaceProps>
}
