import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from '@/shared/lib/notify'

import type { PendingAttachment } from '@/shared/lib/attachment'
import { filesToAttachments } from '@/shared/lib/attachments/file-staging'

export interface StagedAttachments {
  /** Files staged on a comment draft and not yet sent. */
  attachments: PendingAttachment[]
  addFiles: (files: File[]) => Promise<void>
  removeAttachment: (id: string) => void
  /** Drops every staged attachment and revokes its object URL. */
  clearAttachments: () => void
}

/**
 * The files a comment draft carries: holds the staged list, reports files that could not be
 * read, and revokes preview object URLs on removal, clear and unmount.
 */
export function useStagedAttachments(): StagedAttachments {
  const [attachments, setAttachments] = useState<PendingAttachment[]>([])

  // Mirror the live list into a ref so the unmount cleanup below revokes the
  // CURRENT preview URLs (an empty-dep effect would otherwise close over the
  // initial empty list and leak any staged-but-unsent previews on unmount).
  const attachmentsRef = useRef(attachments)
  // eslint-disable-next-line react-hooks/refs
  attachmentsRef.current = attachments
  useEffect(
    () => () => {
      for (const p of attachmentsRef.current) if (p.previewUrl) URL.revokeObjectURL(p.previewUrl)
    },
    [],
  )

  const addFiles = useCallback(async (files: File[]) => {
    const { pending, rejected } = await filesToAttachments(files)
    if (pending.length > 0) setAttachments((prev) => [...prev, ...pending])
    if (rejected.length > 0) {
      // The count is the headline; the per-file reasons are the body.
      toast.error(
        rejected.length === 1
          ? 'Could not attach one file'
          : `Could not attach ${rejected.length} files`,
        { description: rejected.join('\n') },
      )
    }
  }, [])

  const removeAttachment = useCallback((id: string) => {
    setAttachments((prev) => {
      const found = prev.find((p) => p.id === id)
      if (found?.previewUrl) URL.revokeObjectURL(found.previewUrl)
      return prev.filter((p) => p.id !== id)
    })
  }, [])

  const clearAttachments = useCallback(() => {
    setAttachments((prev) => {
      for (const pending of prev) if (pending.previewUrl) URL.revokeObjectURL(pending.previewUrl)
      return []
    })
  }, [])

  return { attachments, addFiles, removeAttachment, clearAttachments }
}
