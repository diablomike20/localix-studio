import type { AgentTool, AgentToolResult } from '@localixai/mini-app-sdk/backend'
import type { ZodType } from 'zod'

import type {
  McpCallResult,
  McpCaller,
  McpPrompt,
  McpPromptSet,
  McpTool,
  McpToolset,
} from '../features/mcp-server/contracts'
import { createMiniAppGuideTool, MINI_APP_GUIDE_TOOL } from '../features/mini-apps/guide-tool'
import type { LoadedMiniApps } from '../features/mini-apps/loader-contract'
import { agentToolName } from '../features/mini-apps/tool-policy'
import { isPathWithin } from '../lib/path-containment'

/**
 * The mini apps' agent tools as the MCP server's toolset: each loaded tool under `<app>__<tool>`,
 * its zod input as JSON Schema, `mutates` and `behaviorHints` as MCP annotations, and the guide
 * tool when an app ships a guide; and each command as a prompt under the same `<app>__<name>`, which
 * a harness offers as a slash command. Read per request from the scopes the backend host loaded
 * last, so an enable, disable or rebuild is seen on the next call.
 */

/** One loaded scope: the global one (`projectId` '') or a project, with its folder. */
export interface LoadedScope {
  projectId: string
  cwd: string
  loaded: LoadedMiniApps
}

/** The project scope whose folder holds `cwd` (the deepest), else the global one. */
export function scopeFor(scopes: readonly LoadedScope[], cwd: string | undefined) {
  const global = scopes.find((scope) => scope.projectId === '')
  if (!cwd) return global
  const holding = scopes.filter((scope) => scope.projectId !== '' && isPathWithin(scope.cwd, cwd))
  return holding.sort((a, b) => b.cwd.length - a.cwd.length)[0] ?? global
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const asZod = (schema: unknown): ZodType | null =>
  isRecord(schema) && typeof (schema as { safeParse?: unknown }).safeParse === 'function'
    ? (schema as unknown as ZodType)
    : null

// Zod v4 states the JS safe-integer bounds on every unbounded integer: noise in every schema.
const SAFE_INT = Number.MAX_SAFE_INTEGER
function stripSafeIntBounds(node: unknown): void {
  if (Array.isArray(node)) return node.forEach(stripSafeIntBounds)
  if (!isRecord(node)) return
  if (node.maximum === SAFE_INT) delete node.maximum
  if (node.minimum === -SAFE_INT) delete node.minimum
  for (const value of Object.values(node)) stripSafeIntBounds(value)
}

const schemas = new WeakMap<object, Record<string, unknown>>()

/** A tool's input as an MCP input schema: always an object at the root. */
export function inputSchemaOf(tool: AgentTool): Record<string, unknown> {
  const zod = asZod(tool.inputSchema)
  if (!zod) return { type: 'object' }
  const kept = schemas.get(zod)
  if (kept) return kept
  let schema: Record<string, unknown> = { type: 'object' }
  try {
    const { $schema: _, ...rest } = (
      zod as unknown as { toJSONSchema: (o?: object) => Record<string, unknown> }
    ).toJSONSchema({ io: 'input', unrepresentable: 'any' })
    // A top-level union of objects is still an object: say so, as MCP requires.
    schema = rest.type === undefined ? { type: 'object', ...rest } : rest
  } catch {
    // A schema zod cannot render still takes its arguments; the tool's own parse judges them.
  }
  stripSafeIntBounds(schema)
  schemas.set(zod, schema)
  return schema
}

export function describeTool(name: string, tool: AgentTool): McpTool {
  const readOnly = tool.behaviorHints?.readOnlyHint ?? tool.mutates === false
  return {
    name,
    ...(tool.label ? { title: tool.label } : {}),
    description: tool.description,
    inputSchema: inputSchemaOf(tool),
    annotations: {
      ...(tool.label ? { title: tool.label } : {}),
      ...tool.behaviorHints,
      readOnlyHint: readOnly,
    },
  }
}

export function toMcpResult(result: AgentToolResult): McpCallResult {
  const content: McpCallResult['content'] = []
  const text = result.content || (result.isError ? (result.error?.message ?? '') : '')
  if (text) content.push({ type: 'text', text })
  for (const part of result.contentParts ?? []) {
    if (part.type === 'image')
      content.push({ type: 'image', data: part.data, mimeType: part.mediaType })
    else if (part.text !== text) content.push({ type: 'text', text: part.text })
  }
  return {
    content,
    ...(isRecord(result.details) ? { structuredContent: result.details } : {}),
    ...(result.isError ? { isError: true } : {}),
  }
}

const failure = (text: string): McpCallResult => ({
  content: [{ type: 'text', text }],
  isError: true,
})

/** The tools a caller sees: each loaded tool by its agent name, and the guide tool. */
function toolsFor(scope: LoadedScope | undefined): Map<string, AgentTool> {
  const tools = new Map<string, AgentTool>()
  if (!scope) return tools
  for (const { app, tool } of scope.loaded.tools) tools.set(agentToolName(app, tool.name), tool)
  if (scope.loaded.guides.length > 0)
    tools.set(MINI_APP_GUIDE_TOOL, createMiniAppGuideTool(scope.loaded.guides) as AgentTool)
  return tools
}

function instructionsFor(scope: LoadedScope | undefined): string | undefined {
  if (!scope || scope.loaded.loaded.length === 0) return undefined
  const guided = new Set(scope.loaded.guides.map((guide) => guide.app))
  const lines = scope.loaded.loaded
    .filter((entry) => !entry.error)
    .map(
      (entry) =>
        `- ${entry.name}: ${entry.description}${guided.has(entry.name) ? ` (read its guide with ${MINI_APP_GUIDE_TOOL} first)` : ''}`,
    )
  const sections = scope.loaded.promptSections.map(
    (section) => `## ${section.title} (${section.app})\n\n${section.content}`,
  )
  return [
    'Localix mini apps. Each tool is named <app>__<tool>.',
    ...lines,
    ...(sections.length ? ['', ...sections] : []),
  ].join('\n')
}

/**
 * The one argument every command takes: what was typed after it. The prompt names it in Localix's
 * own `${NAME}` form (as a prompt section names a setting), never in a plugin's spelling (X6).
 */
const COMMAND_ARGUMENT = { name: 'arguments', description: 'What to run it on', required: false }
const COMMAND_ARGUMENT_PLACEHOLDER = '${arguments}'

type LoadedCommand = LoadedMiniApps['commands'][number]

/**
 * The commands a caller sees, by prompt name. A nested command's `:` is not a character of a
 * slash command, so it is written `_`; of two that then collide, the first declared keeps it.
 */
function commandsFor(scope: LoadedScope | undefined): Map<string, LoadedCommand> {
  const commands = new Map<string, LoadedCommand>()
  for (const command of scope?.loaded.commands ?? []) {
    const name = agentToolName(command.app, command.name.replaceAll(':', '_'))
    if (!commands.has(name)) commands.set(name, command)
  }
  return commands
}

function miniAppPrompts(scopes: () => readonly LoadedScope[]): McpPromptSet {
  return {
    list: (caller) =>
      [...commandsFor(scopeFor(scopes(), caller.cwd))].map(([name, command]): McpPrompt => ({
        name,
        ...(command.description ? { description: command.description } : {}),
        arguments: [COMMAND_ARGUMENT],
      })),
    get(caller, name, args) {
      const command = commandsFor(scopeFor(scopes(), caller.cwd)).get(name)
      if (!command) return null
      const text = command.prompt.replaceAll(COMMAND_ARGUMENT_PLACEHOLDER, args.arguments ?? '')
      return {
        ...(command.description ? { description: command.description } : {}),
        messages: [{ role: 'user', content: { type: 'text', text } }],
      }
    },
  }
}

export function createMiniAppMcpToolset(scopes: () => readonly LoadedScope[]): McpToolset {
  return {
    prompts: miniAppPrompts(scopes),
    list: (caller: McpCaller) =>
      [...toolsFor(scopeFor(scopes(), caller.cwd))].map(([name, tool]) => describeTool(name, tool)),
    instructions: (caller) => instructionsFor(scopeFor(scopes(), caller.cwd)),
    async call(caller, name, args, signal) {
      const scope = scopeFor(scopes(), caller.cwd)
      const tool = toolsFor(scope).get(name)
      if (!tool) return null
      const zod = asZod(tool.inputSchema)
      const parsed = zod ? zod.safeParse(args) : { success: true as const, data: args }
      if (!parsed.success) return failure(`Invalid arguments for ${name}: ${parsed.error.message}`)
      try {
        const result = await tool.execute(
          `mcp-${crypto.randomUUID()}`,
          parsed.data,
          signal,
          undefined,
          // The project whose scope answers; a chat outside every project names none.
          scope?.projectId ? { project: { id: scope.projectId } } : {},
        )
        return toMcpResult(result)
      } catch (error) {
        return failure(error instanceof Error ? error.message : String(error))
      }
    },
  }
}
