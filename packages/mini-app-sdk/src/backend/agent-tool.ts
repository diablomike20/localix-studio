/**
 * AGENT TOOLS — what a mini app gives the agent, and the one shape the host reads.
 *
 * The agent is a harness behind localixd (Claude Code, Codex, any ACP agent). Localix serves every
 * loaded mini app's tools to it as one MCP server: a tool's `name` (prefixed by the app), its
 * `description`, its `inputSchema` turned into JSON Schema, and its `label` as the MCP title. What a
 * call may do is told by `mutates`, `classify` and `behaviorHints`, which become the MCP tool
 * annotations (`readOnlyHint`, `destructiveHint`, …): the harness decides whether to ask the person.
 */
import type { z } from 'zod'

/**
 * How far one call reaches, narrowest first: `read` and `view` change nothing, `session` changes
 * the conversation's own state, `files` the working folder, `host` this machine, `external` the
 * world beyond it.
 */
export type CallEffect = 'read' | 'view' | 'session' | 'files' | 'host' | 'external'

/** The class of one call: its reach, and whether it cannot be undone or needs the person. */
export interface CallClass {
  effect: CallEffect
  irreversible?: boolean
  needsHuman?: boolean
}

/** MCP's tool annotations, as the tool states them; `classify` refines them per tool. */
export interface AgentToolBehaviorHints {
  readOnlyHint?: boolean
  destructiveHint?: boolean
  idempotentHint?: boolean
  openWorldHint?: boolean
}

/** A file or picture a tool returns beside its text, carried inline as base64. */
export type AgentToolContentPart =
  | { type: 'text'; text: string }
  | { type: 'image'; mediaType: string; data: string }

/** Why a call failed, for the model (`message`) and for the person reading the transcript. */
export interface AgentToolError {
  message: string
  userMessage?: string
  retryable?: boolean
}

/** What a call answers: text for the model, optional pictures, and structured details. */
export interface AgentToolResult<TDetails = unknown> {
  content: string
  contentParts?: AgentToolContentPart[]
  details?: TDetails
  isError?: boolean
  error?: AgentToolError
}

/**
 * Where a call comes from: the project whose chat made it, when the chat is filed in one. Absent
 * for a chat outside every project, so a tool that keeps data per project says it needs one.
 */
export interface AgentToolExecutionContext {
  project?: { id: string }
}

export interface AgentTool<TInput = unknown, TDetails = unknown> {
  /** Unique within the mini app; the host prefixes it with the app's name. */
  name: string
  /** What the tool does, for the model. When to use it belongs in the app's `guide.md`. */
  description: string
  inputSchema: z.ZodType<TInput>
  /** A short title for the person (the MCP tool title). */
  label?: string
  /** `false` declares the tool read-only; anything else is treated as a change. */
  mutates?: boolean
  /** The class of one call from its input, for tools whose actions differ. */
  classify?: (input: unknown) => CallClass
  behaviorHints?: AgentToolBehaviorHints
  // Method shorthand on purpose: a registry holds `AgentTool<unknown>`, and only a method's
  // bivariant parameter check lets a concrete `AgentTool<{ action: … }>` be assigned into one.
  execute(
    toolCallId: string,
    input: TInput,
    signal?: AbortSignal,
    onUpdate?: (details: Partial<TDetails>) => void,
    context?: AgentToolExecutionContext,
  ): Promise<AgentToolResult<TDetails>>
}

/** Types a tool literal against {@link AgentTool}; returns it unchanged. */
export function defineAgentTool<TInput = unknown, TDetails = unknown>(
  tool: AgentTool<TInput, TDetails>,
): AgentTool<TInput, TDetails> {
  return tool
}
