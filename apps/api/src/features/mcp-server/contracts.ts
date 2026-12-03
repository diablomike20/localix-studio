/**
 * Localix's own MCP server: what it serves and who asks.
 *
 * A harness behind localixd (Claude Code, Codex, any ACP agent) is given this server in
 * `session/new` (`mcpServers`) and reaches Localix's tools through it, over MCP's streamable HTTP
 * transport (spec 2025-06-18). The server knows nothing of who provides the tools: a
 * {@link McpToolset} does, and the composition root hands one in.
 */

/** The protocol revision this server speaks, and the ones it accepts from a client. */
export const MCP_PROTOCOL_VERSION = '2025-06-18'
export const MCP_SUPPORTED_VERSIONS: readonly string[] = ['2025-06-18', '2025-03-26']

/**
 * The header the host puts on the server's entry in `mcpServers`, so a call says where it runs:
 * the chat's working folder, which names the project whose mini apps answer.
 */
export const MCP_CWD_HEADER = 'x-localix-cwd'

/** Where one request comes from, read from the header above. */
export interface McpCaller {
  cwd?: string
}

/** MCP's tool annotations: hints for the harness's permission prompt, never a guarantee. */
export interface McpToolAnnotations {
  title?: string
  readOnlyHint?: boolean
  destructiveHint?: boolean
  idempotentHint?: boolean
  openWorldHint?: boolean
}

/** One tool as `tools/list` describes it. `inputSchema` is a JSON Schema object. */
export interface McpTool {
  name: string
  title?: string
  description: string
  inputSchema: Record<string, unknown>
  annotations?: McpToolAnnotations
}

/** A block of a tool's answer. */
export type McpContent =
  | { type: 'text'; text: string }
  | { type: 'image'; data: string; mimeType: string }

/** What `tools/call` answers. `isError` is the tool's own failure, which the model reads. */
export interface McpCallResult {
  content: McpContent[]
  structuredContent?: Record<string, unknown>
  isError?: boolean
}

/** One argument of a prompt. MCP passes every argument's value as a string. */
export interface McpPromptArgument {
  name: string
  description?: string
  required?: boolean
}

/** One prompt as `prompts/list` describes it; a harness offers it as a slash command. */
export interface McpPrompt {
  name: string
  description?: string
  arguments?: McpPromptArgument[]
}

/** What `prompts/get` answers: the messages the harness sends in the prompt's place. */
export interface McpPromptResult {
  description?: string
  messages: Array<{ role: 'user' | 'assistant'; content: { type: 'text'; text: string } }>
}

/** The prompts behind the server, read per request like the tools. */
export interface McpPromptSet {
  list(caller: McpCaller): readonly McpPrompt[] | Promise<readonly McpPrompt[]>
  /** null when no prompt has that name for this caller (a protocol error). */
  get(
    caller: McpCaller,
    name: string,
    args: Record<string, string>,
  ): McpPromptResult | null | Promise<McpPromptResult | null>
}

/** The tools behind the server, asked per request so a reload is seen at once. */
export interface McpToolset {
  list(caller: McpCaller): readonly McpTool[] | Promise<readonly McpTool[]>
  /** null when no tool has that name for this caller (a protocol error, not a tool failure). */
  call(
    caller: McpCaller,
    name: string,
    args: Record<string, unknown>,
    signal: AbortSignal,
  ): Promise<McpCallResult | null>
  /** Read once by the client at `initialize`: how to use the tools, for the model. */
  instructions?(caller: McpCaller): string | undefined | Promise<string | undefined>
  /** Its prompts; without them the server announces no `prompts` capability. */
  prompts?: McpPromptSet
}
