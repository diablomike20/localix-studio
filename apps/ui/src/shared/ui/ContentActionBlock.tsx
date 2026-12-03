import type { ReactNode } from 'react'
import type { ActionTarget } from '@localixai/mini-app-sdk/ui'
import { FLOATING_SURFACE } from '@localixai/kit/workbench-toolbar'
import { ContributedActions } from './ContributedActions'

/** A link's contributed actions, floating above it on hover or focus. */
export function ContentLinkActions({
  target,
  children,
}: {
  target: ActionTarget
  children: ReactNode
}) {
  return (
    <span className="group/link relative inline-flex items-baseline">
      {children}
      <span
        className={`${FLOATING_SURFACE} lx-media-actions pointer-events-none absolute bottom-full left-0 z-(--z-controls) flex p-0.5 opacity-0 empty:hidden group-hover/link:pointer-events-auto group-hover/link:opacity-100 group-focus-within/link:pointer-events-auto group-focus-within/link:opacity-100`}
      >
        <ContributedActions target={target} />
      </span>
    </span>
  )
}
