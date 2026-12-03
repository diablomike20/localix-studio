import { toast } from '@/shared/lib/notify'
import type { DesktopUpdateApplyResult } from '@/shared/hooks/useDesktopUpdate'

/**
 * Restart into a downloaded update. Chats run in localixd, so restarting Studio cuts none of them
 * off and there is nothing to warn about first. A successful install never returns: it relaunches.
 * Coming back means the update did not happen, and the reason the shell gave is reported.
 */
export async function restartToUpdate(
  apply: () => Promise<DesktopUpdateApplyResult>,
  setBusy: (busy: boolean) => void,
  notifyError: typeof toast.error = toast.error,
): Promise<void> {
  setBusy(true)
  try {
    const result = await apply()
    if (!result.ok) notifyError('Could not install the update', { description: result.error })
  } finally {
    setBusy(false)
  }
}
