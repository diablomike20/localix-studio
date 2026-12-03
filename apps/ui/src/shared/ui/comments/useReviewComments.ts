import { useCallback } from 'react'
import {
  useComments,
  useScopeComments,
  type CommentAnchor,
} from '@localixai/mini-app-sdk/ui/comments'

import { attachmentParts, type MessageAttachment } from '@/shared/lib/attachment'
import { composerBus, textPart } from '@/shared/lib/composerBus'

export interface ReviewCommentInput {
  anchor: CommentAnchor
  /** The person's note. */
  body: string
  /** What the observation is about, shown on the comment (`Preview: button.primary`). */
  label: string
  /** The text the chat gets: what was reviewed, and the note about it. */
  content: string
  /** Evidence captured with it (a screenshot of the picked element). */
  assets?: MessageAttachment[]
}

export interface ReviewComments {
  comments: ReturnType<typeof useScopeComments>
  /** Record one observation for the surface, and put it in the chat's composer. */
  add: (input: ReviewCommentInput) => string
  /** An edited note goes to the composer again, beside the earlier text the person can edit. */
  restage: (id: string, input: Omit<ReviewCommentInput, 'anchor'>) => void
  remove: (id: string) => void
  clear: () => void
}

/**
 * Review comments of one surface (a preview's picks): kept for the surface, and each one handed
 * to the chat's composer as it is made. The composer is the shared chat's, which owns its draft:
 * what was handed to it stays there to edit or delete, so removing a comment here removes only
 * the surface's marker.
 */
function handOver(input: Omit<ReviewCommentInput, 'anchor'>): void {
  const parts = [textPart(input.content), ...(input.assets ?? []).flatMap(attachmentParts)]
  void composerBus.insert({ parts })
}

export function useReviewComments(scope: string): ReviewComments {
  const comments = useScopeComments(scope)
  const addComment = useComments((s) => s.add)
  const removeComment = useComments((s) => s.remove)
  const clearScope = useComments((s) => s.clearScope)

  const add = useCallback(
    (input: ReviewCommentInput) => {
      const id = addComment(scope, input.anchor, input.body)
      handOver(input)
      return id
    },
    [addComment, scope],
  )

  const restage = useCallback(
    (_id: string, input: Omit<ReviewCommentInput, 'anchor'>) => handOver(input),
    [],
  )

  const remove = useCallback((id: string) => removeComment(id), [removeComment])
  const clear = useCallback(() => clearScope(scope), [clearScope, scope])

  return { comments, add, restage, remove, clear }
}
