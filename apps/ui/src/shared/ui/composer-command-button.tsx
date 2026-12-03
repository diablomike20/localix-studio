import type { ComponentProps } from 'react'
import { SquareTerminal } from 'lucide-react'

import { composerBus, textPart } from '@/shared/lib/composerBus'
import { cn } from '@localixai/mini-app-sdk/ui/classes'
import { Button } from '@localixai/kit/button'

export type ComposerCommandButtonProps = Omit<
  ComponentProps<typeof Button>,
  'children' | 'onClick'
> & {
  /** Command shown to the user. */
  command: string
  /** Text staged in the composer; defaults to the visible command. */
  insertText?: string
  /** The terminal glyph before the command; off where the monospace text says enough. */
  glyph?: boolean
}

/**
 * Shared clickable command token. It stages an editable command through the
 * canonical composer bus, so empty states, tips, and mini app surfaces never
 * grow their own prompt-prefill path.
 */
export function ComposerCommandButton({
  command,
  insertText = command,
  glyph = true,
  className,
  title = 'Insert into composer',
  disabled,
  ...props
}: ComposerCommandButtonProps) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      data-slot="composer-command-button"
      className={cn(
        'h-auto min-h-5 shrink-0 gap-1 rounded-md bg-transparent px-1.5 py-0.5 font-mono text-2xs text-text-soft hover:text-text-strong',
        className,
      )}
      title={title}
      disabled={disabled}
      onClick={() => {
        void composerBus.insert({ parts: [textPart(insertText)] })
      }}
      {...props}
    >
      {glyph && <SquareTerminal className="size-3.5" aria-hidden="true" />}
      {command}
    </Button>
  )
}
