import { composerBus, textPart } from '@/shared/lib/composerBus'
import { toast } from '@/shared/lib/notify'
import type { NotificationEntry } from './types'

/**
 * Handing a problem to the agent.
 *
 * The Event Center already holds the only complete account of a failure — what is wrong, in which
 * field, on which line, and what to write instead. Until now the person had to retype that into the
 * composer, which meant the agent worked from a paraphrase of a report the app had already written
 * perfectly well.
 *
 * Nothing new was needed to fix that. A `snippet` binding is the one context kind whose payload
 * travels from the client verbatim — the server has nothing to re-read for a row that lives in this
 * browser — and the composer already accepts one from any producer. So this is a translation, not a
 * mechanism: the same route `askAgentAboutHunk` uses to hand over a diff.
 *
 * Deliberately never auto-sends. The person attaches the problem and says what they want done with
 * it; an agent that starts working the moment you click a notification is a worse product than one
 * that waits to be asked.
 */

/** The report as the model should read it: the headline, then the detail lines as written. */
export function problemHandoffText(entry: NotificationEntry): string {
  const where = entry.origin.label ? ` (${entry.origin.label})` : ''
  return [`Problem reported by Localix${where}: ${entry.title}`, entry.message]
    .filter(Boolean)
    .join('\n')
}

/** Put one Event Center problem in the chat's composer as context; says so when no chat is open. */
export function sendProblemToAgent(entry: NotificationEntry): void {
  void composerBus.insert({ parts: [textPart(problemHandoffText(entry))] }).then((taken) => {
    if (!taken) toast.info('Open a conversation to send the problem to')
  })
}
