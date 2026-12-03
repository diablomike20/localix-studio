/**
 * Naming policy for mini app tools. A tool's own name is unique within its app; the agent sees it
 * as `<app>__<tool>` through Localix's MCP server (`features/mcp-server`), so two apps never
 * collide and no app can shadow a harness's built-in tool.
 *
 * A canonical tool name: 1–64 lowercase ASCII letters, digits and underscores, never leading with
 * an underscore. Lowercase is part of identity: a harness's permission rules read a tool name
 * without case, so `Note` beside `note` would be one tool to them.
 */
export const TOOL_NAME_RE = /^[a-z0-9][a-z0-9_]{0,63}$/

/** What separates the app from the tool in the name the agent sees. */
export const MINI_APP_TOOL_SEPARATOR = '__'

/**
 * Native mini apps are trusted code, but their model-facing metadata shares every request's
 * context budget. This ceiling leaves ample room for detailed guidance while preventing one mini
 * app from crowding out the run.
 */
export const MINI_APP_TOOL_DESCRIPTION_MAX_CHARS = 4_000

export function capMiniAppToolDescription(description: string): string {
  if (description.length <= MINI_APP_TOOL_DESCRIPTION_MAX_CHARS) return description
  return `${description.slice(0, MINI_APP_TOOL_DESCRIPTION_MAX_CHARS - 1)}…`
}

/** True when a mini app may register a tool under this name. */
export function isAcceptableToolName(name: string): boolean {
  return TOOL_NAME_RE.test(name) && !name.includes(MINI_APP_TOOL_SEPARATOR)
}

/** The name the agent sees for `tool` of `app`. */
export function agentToolName(app: string, tool: string): string {
  return `${app}${MINI_APP_TOOL_SEPARATOR}${tool}`
}
