import { promises as fs } from 'node:fs'

import { defineAgentTool, type CallClass } from '@localixai/mini-app-sdk/backend'
import { resolveWithin } from '@localixai/path-containment'
import { z } from 'zod'

/**
 * The guide tool — what the agent reads before it first uses a mini app.
 *
 * A mini app's `guide.md` says which of its tools does what and what to tell the person. Twenty
 * guides in the MCP instructions would cost every turn about twenty thousand tokens, so the
 * instructions list each enabled mini app in one line and the agent reads a guide when it needs
 * one, as it reads a skill. It is the MCP server's one tool no mini app registers, so its name
 * carries no app prefix.
 */
export interface MiniAppGuide {
  /** The mini app's name. */
  app: string
  /** The guide's absolute path, already contained in the mini app's folder. */
  file: string
  /** The app's `guide/` folder, where the pages its guide links to live (`<page>.md`). */
  pages?: string
}

export const MINI_APP_GUIDE_TOOL = 'mini_app_guide'
/** A guide is instructions, not a document: past this it is cut, and says so. */
export const MINI_APP_GUIDE_MAX_CHARS = 32_000

const inputSchema = z.object({
  app: z.string().describe('The mini app, by the name the instructions list it under.'),
  page: z
    .string()
    .optional()
    .describe('A page the guide links to (guide/<page>.md), by its name without .md.'),
})

const READ: CallClass = { effect: 'read' }

export function createMiniAppGuideTool(guides: readonly MiniAppGuide[]) {
  return defineAgentTool({
    name: MINI_APP_GUIDE_TOOL,
    label: 'Mini app guide',
    description:
      "Read an enabled mini app's guide: which of its tools does what, and what to tell the person. Read it before you first use the app.",
    inputSchema,
    mutates: false,
    classify: () => READ,
    async execute(_toolCallId, input) {
      const app = input.app.trim()
      const guide = guides.find((entry) => entry.app === app)
      if (!guide) {
        const known = guides.map((entry) => entry.app).join(', ') || 'none'
        return {
          content: `No enabled mini app called "${app}" has a guide. Mini apps with one: ${known}.`,
          isError: true,
        }
      }
      const page = input.page?.trim()
      const file = page
        ? guide.pages
          ? resolveWithin(guide.pages, `${page}.md`)
          : null
        : guide.file
      let text: string
      try {
        if (!file) throw new Error('outside')
        text = await fs.readFile(file, 'utf8')
      } catch {
        return {
          content: page
            ? `The ${app} guide has no page "${page}".`
            : `The ${app} mini app ships no guide.`,
          isError: true,
        }
      }
      if (text.length <= MINI_APP_GUIDE_MAX_CHARS) return { content: text }
      return {
        content: `${text.slice(0, MINI_APP_GUIDE_MAX_CHARS)}\n\n[The guide was cut at ${MINI_APP_GUIDE_MAX_CHARS} characters.]`,
      }
    },
  })
}
