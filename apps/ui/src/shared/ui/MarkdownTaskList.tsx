import {
  createContext,
  useCallback,
  useContext,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from 'react'
import { Checkbox } from '@localixai/kit/checkbox'

/**
 * A CHECKLIST THE READER CAN TICK, in Markdown whose SOURCE is its store — a board's text element:
 * a tick rewrites that item's `[ ]` / `[x]` and hands the new text back, the edit a person would
 * otherwise make by hand. Anywhere else a GFM task box stays the disabled picture it is.
 */
const SourceTaskContext = createContext<((offset: number, checked: boolean) => void) | null>(null)

/** An item's box, at the item's source offset: the bullet, then `[ ]`/`[x]`. */
const TASK_BOX_AT = /^([ \t]*(?:[-*+]|\d+[.)])[ \t]+\[)[ xX](\])/

/** The source with the task item at `offset` ticked or cleared; null when no box is there. */
export function toggleTaskInSource(source: string, offset: number, checked: boolean) {
  const match = TASK_BOX_AT.exec(source.slice(offset))
  if (!match) return null
  const box = offset + match[1]!.length
  return `${source.slice(0, box)}${checked ? 'x' : ' '}${source.slice(box + 1)}`
}

export function SourceTasks({
  source,
  onSourceChange,
  children,
}: {
  source: string
  onSourceChange: (source: string) => void
  children: ReactNode
}) {
  const toggle = useCallback(
    (offset: number, checked: boolean) => {
      const next = toggleTaskInSource(source, offset, checked)
      if (next !== null) onSourceChange(next)
    },
    [source, onSourceChange],
  )
  return <SourceTaskContext.Provider value={toggle}>{children}</SourceTaskContext.Provider>
}

type MarkdownInputProps = ComponentPropsWithoutRef<'input'> & {
  node?: unknown
  /** The item's source offset, set by `<Markdown>` on every task box. */
  'data-task-key'?: number | string
}

export function MarkdownInput({
  node: _node,
  'data-task-key': taskKey,
  ...props
}: MarkdownInputProps) {
  const editSource = useContext(SourceTaskContext)
  if (props.type !== 'checkbox') return <input {...props} />
  if (editSource && taskKey !== undefined) {
    const marked = Boolean(props.checked)
    return (
      <Checkbox
        checked={marked}
        onChange={() => editSource(Number(taskKey), !marked)}
        aria-label={marked ? 'Mark as not done' : 'Mark as done'}
        className="lx-task-box nodrag"
      />
    )
  }
  return (
    <Checkbox checked={Boolean(props.checked)} disabled readOnly className="lx-task-box nodrag" />
  )
}
