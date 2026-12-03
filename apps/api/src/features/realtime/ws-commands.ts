import { z } from 'zod'

// Client→server command protocol for the multiplexed realtime socket. Pure
// parsing/validation: maps an inbound envelope to a typed `RealtimeCommand` the
// route then dispatches. Kept apart from the socket wiring in ws.ts so the
// command surface is unit-testable in isolation.

const lspDocSchema = z.object({
  projectId: z.string().min(1),
  file: z.string().min(1),
  content: z.string(),
})
const lspCloseSchema = z.object({ projectId: z.string().min(1), file: z.string().min(1) })
const lspWorkspaceSymbolsSchema = z.object({ projectId: z.string().min(1), query: z.string() })
const positionSchema = z.object({
  line: z.number().int().min(0),
  character: z.number().int().min(0),
})
const rangeSchema = z.object({ start: positionSchema, end: positionSchema })
const lspPositionSchema = z.object({
  projectId: z.string().min(1),
  file: z.string().min(1),
  position: positionSchema,
})
const lspRenameSchema = lspPositionSchema.extend({ newName: z.string().min(1) })
const lspCodeActionSchema = z.object({
  projectId: z.string().min(1),
  file: z.string().min(1),
  range: rangeSchema,
  // Scope the request by kind (`context.only`); absent → server defaults to quickfix.
  kinds: z.array(z.string().min(1)).optional(),
  // The editor's own lightbulb probe is `automatic`; absent → `invoked` (see CodeActionTrigger).
  trigger: z.enum(['invoked', 'automatic']).optional(),
})
// A code action carried back for `lsp.applyCodeAction`. `edit` (an eager, already-
// flattened WorkspaceEdit) and `data` (opaque, round-tripped on codeAction/resolve)
// are both optional — the server resolves the edit when absent.
const codeActionSchema = z.object({
  title: z.string().min(1),
  kind: z.string().optional(),
  isPreferred: z.boolean().optional(),
  edit: z
    .array(
      z.object({
        file: z.string().min(1),
        edits: z.array(z.object({ range: rangeSchema, newText: z.string() })),
      }),
    )
    .optional(),
  command: z
    .object({ command: z.string(), title: z.string(), arguments: z.array(z.unknown()).optional() })
    .optional(),
  data: z.unknown().optional(),
})
const lspApplyCodeActionSchema = z.object({
  projectId: z.string().min(1),
  file: z.string().min(1),
  action: codeActionSchema,
})
const lspFormatSchema = z.object({
  projectId: z.string().min(1),
  file: z.string().min(1),
  options: z.object({ tabSize: z.number().int().min(1).max(16), insertSpaces: z.boolean() }),
})
const lspInlayHintSchema = z.object({
  projectId: z.string().min(1),
  file: z.string().min(1),
  range: rangeSchema,
})
const lspDocumentColorSchema = z.object({
  projectId: z.string().min(1),
  file: z.string().min(1),
})
/**
 * Declare (or drop) the projects this connection shows: their terminals', language servers' and
 * watched files' frames reach it. A subscribe/unsubscribe pair carrying ids, as the generic live
 * streams of `ext/ws-frame-registry.ts` are; `max` bounds a buggy client, not real usage.
 */
const WATCH_PROJECTS_PER_COMMAND = 64
const watchProjectsSchema = z.object({
  projectIds: z.array(z.string().min(1)).min(1).max(WATCH_PROJECTS_PER_COMMAND),
})

/** A chat page's frame: an intent of Localix Code's contract, decoded by the host. */
const chatPageSchema = z.object({
  view: z.string().min(1).max(200),
  /** The project whose window draws the page; absent for a page of no project. */
  project: z.string().min(1).max(200).optional(),
  message: z.unknown(),
})
const chatClosedSchema = z.object({ view: z.string().min(1).max(200), returns: z.boolean() })

export type LspPosition = z.infer<typeof lspPositionSchema>['position']
export type LspRange = z.infer<typeof rangeSchema>
export type LspCodeActionPayload = z.infer<typeof codeActionSchema>
export type LspFormattingOptions = z.infer<typeof lspFormatSchema>['options']

export type RealtimeCommand =
  | { kind: 'chat.page'; view: string; project: string | null; message: unknown }
  | { kind: 'chat.closed'; view: string; returns: boolean }
  | { kind: 'lsp.open'; projectId: string; file: string; content: string }
  | { kind: 'lsp.change'; projectId: string; file: string; content: string }
  | { kind: 'lsp.close'; projectId: string; file: string }
  | { kind: 'lsp.save'; projectId: string; file: string }
  | { kind: 'lsp.hover'; projectId: string; file: string; position: LspPosition }
  | { kind: 'lsp.completion'; projectId: string; file: string; position: LspPosition }
  | { kind: 'lsp.definition'; projectId: string; file: string; position: LspPosition }
  | { kind: 'lsp.implementation'; projectId: string; file: string; position: LspPosition }
  | { kind: 'lsp.typeDefinition'; projectId: string; file: string; position: LspPosition }
  | { kind: 'lsp.references'; projectId: string; file: string; position: LspPosition }
  | { kind: 'lsp.documentHighlight'; projectId: string; file: string; position: LspPosition }
  | { kind: 'lsp.signatureHelp'; projectId: string; file: string; position: LspPosition }
  | { kind: 'lsp.inlayHint'; projectId: string; file: string; range: LspRange }
  | { kind: 'lsp.documentColor'; projectId: string; file: string }
  | { kind: 'lsp.prepareRename'; projectId: string; file: string; position: LspPosition }
  | { kind: 'lsp.rename'; projectId: string; file: string; position: LspPosition; newName: string }
  | { kind: 'lsp.formatDocument'; projectId: string; file: string; options: LspFormattingOptions }
  | {
      kind: 'lsp.codeAction'
      projectId: string
      file: string
      range: LspRange
      kinds?: string[]
      trigger?: 'invoked' | 'automatic'
    }
  | { kind: 'lsp.applyCodeAction'; projectId: string; file: string; action: LspCodeActionPayload }
  | { kind: 'lsp.documentSymbols'; projectId: string; file: string }
  | { kind: 'lsp.workspaceSymbols'; projectId: string; query: string }
  | { kind: 'workspace.watch'; projectIds: string[] }
  | { kind: 'workspace.unwatch'; projectIds: string[] }
  // Generic passthrough: any command not matched above. Carries the raw envelope so
  // ws.ts can consult the WS-frame registry (a registry-contributed live stream)
  // before logging it as truly unknown. `data` = the full parsed `{id, t, …}` object.
  | { kind: 'unknown'; t: string | undefined; data: Record<string, unknown> }
  | { kind: 'invalid'; reason: 'bad_request_id' | 'bad_payload' }

export function parseRealtimeCommand(msg: unknown): RealtimeCommand {
  const envelope = z
    .object({ id: z.string().min(1), t: z.string().optional() })
    .passthrough()
    .safeParse(msg)
  if (!envelope.success) return { kind: 'invalid', reason: 'bad_request_id' }

  if (envelope.data.t === 'chat.page') {
    const parsed = chatPageSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    const { view, project, message } = parsed.data
    return { kind: 'chat.page', view, project: project ?? null, message }
  }

  if (envelope.data.t === 'chat.closed') {
    const parsed = chatClosedSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return { kind: 'chat.closed', view: parsed.data.view, returns: parsed.data.returns }
  }

  if (envelope.data.t === 'lsp.open' || envelope.data.t === 'lsp.change') {
    const parsed = lspDocSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return {
      kind: envelope.data.t,
      projectId: parsed.data.projectId,
      file: parsed.data.file,
      content: parsed.data.content,
    }
  }

  if (envelope.data.t === 'lsp.close' || envelope.data.t === 'lsp.save') {
    const parsed = lspCloseSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return { kind: envelope.data.t, projectId: parsed.data.projectId, file: parsed.data.file }
  }

  if (envelope.data.t === 'lsp.documentSymbols') {
    const parsed = lspCloseSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return { kind: 'lsp.documentSymbols', projectId: parsed.data.projectId, file: parsed.data.file }
  }

  if (envelope.data.t === 'lsp.workspaceSymbols') {
    const parsed = lspWorkspaceSymbolsSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return {
      kind: 'lsp.workspaceSymbols',
      projectId: parsed.data.projectId,
      query: parsed.data.query,
    }
  }

  if (envelope.data.t === 'workspace.watch' || envelope.data.t === 'workspace.unwatch') {
    const parsed = watchProjectsSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return { kind: envelope.data.t, projectIds: parsed.data.projectIds }
  }

  if (envelope.data.t === 'lsp.rename') {
    const parsed = lspRenameSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return {
      kind: 'lsp.rename',
      projectId: parsed.data.projectId,
      file: parsed.data.file,
      position: parsed.data.position,
      newName: parsed.data.newName,
    }
  }

  if (envelope.data.t === 'lsp.formatDocument') {
    const parsed = lspFormatSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return {
      kind: 'lsp.formatDocument',
      projectId: parsed.data.projectId,
      file: parsed.data.file,
      options: parsed.data.options,
    }
  }

  if (envelope.data.t === 'lsp.documentColor') {
    const parsed = lspDocumentColorSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return { kind: 'lsp.documentColor', projectId: parsed.data.projectId, file: parsed.data.file }
  }
  if (envelope.data.t === 'lsp.inlayHint') {
    const parsed = lspInlayHintSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return {
      kind: 'lsp.inlayHint',
      projectId: parsed.data.projectId,
      file: parsed.data.file,
      range: parsed.data.range,
    }
  }

  if (envelope.data.t === 'lsp.codeAction') {
    const parsed = lspCodeActionSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return {
      kind: 'lsp.codeAction',
      projectId: parsed.data.projectId,
      file: parsed.data.file,
      range: parsed.data.range,
      kinds: parsed.data.kinds,
      trigger: parsed.data.trigger,
    }
  }

  if (envelope.data.t === 'lsp.applyCodeAction') {
    const parsed = lspApplyCodeActionSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return {
      kind: 'lsp.applyCodeAction',
      projectId: parsed.data.projectId,
      file: parsed.data.file,
      action: parsed.data.action,
    }
  }

  if (
    envelope.data.t === 'lsp.hover' ||
    envelope.data.t === 'lsp.completion' ||
    envelope.data.t === 'lsp.definition' ||
    envelope.data.t === 'lsp.implementation' ||
    envelope.data.t === 'lsp.typeDefinition' ||
    envelope.data.t === 'lsp.references' ||
    envelope.data.t === 'lsp.documentHighlight' ||
    envelope.data.t === 'lsp.signatureHelp' ||
    envelope.data.t === 'lsp.prepareRename'
  ) {
    const parsed = lspPositionSchema.safeParse(envelope.data)
    if (!parsed.success) return { kind: 'invalid', reason: 'bad_payload' }
    return {
      kind: envelope.data.t,
      projectId: parsed.data.projectId,
      file: parsed.data.file,
      position: parsed.data.position,
    }
  }

  return { kind: 'unknown', t: envelope.data.t, data: envelope.data as Record<string, unknown> }
}
