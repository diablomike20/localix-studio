import { isTest, type Rule } from './kit'

/**
 * X6 (`docs/internals/plugins-and-mini-apps.md`): what a Claude Code plugin means belongs to Claude
 * Code. Localix installs, updates and removes plugins by driving the `claude` CLI
 * (`apps/api/src/features/claude-plugins/`) and spells nothing of the format itself.
 */

/**
 * A source file that spells one of these markers in code (strings included, comments not)
 * reimplements a piece of the format: how a plugin is read, its variables substituted, a hook's
 * output judged or a frontmatter field honoured. Tests and testing helpers may spell them to build
 * fixtures. The baseline lists the code that still does, and it only shrinks.
 *
 * The markers match the code with its backslash escapes removed, so a marker written inside a
 * regular expression (`/user_config\./`, `/\$\{CLAUDE_PLUGIN_ROOT\}/`) counts like a string.
 * A bare `${NAME}` is not a marker: Localix's own formats (a mini app manifest, the model catalog,
 * an `.npmrc`) use it too. The `${VAR:-default}` form with a captured name is Claude Code's
 * expansion of MCP and plugin settings, and is one.
 */
const MARKERS = [
  { name: '$ARGUMENTS', pattern: /\$ARGUMENTS/u, what: 'skill arguments' },
  { name: 'CLAUDE_SKILL_DIR', pattern: /CLAUDE_SKILL_DIR/u, what: 'skill variables' },
  { name: '${CLAUDE_PLUGIN_ROOT}', pattern: /\$\{CLAUDE_PLUGIN_ROOT\}/u, what: 'path variables' },
  { name: 'CLAUDE_PLUGIN_DATA', pattern: /CLAUDE_PLUGIN_DATA/u, what: 'plugin variables' },
  { name: 'CLAUDE_PROJECT_DIR', pattern: /CLAUDE_PROJECT_DIR/u, what: 'hook variables' },
  { name: 'CLAUDE_ENV_FILE', pattern: /CLAUDE_ENV_FILE/u, what: 'hook env files' },
  { name: '${VAR:-default}', pattern: /\$\{[^\n/]{0,60}\(\?::-/u, what: 'variable expansion' },
  { name: 'user_config.', pattern: /user_config\./u, what: 'user config references' },
  { name: 'hookSpecificOutput', pattern: /hookSpecificOutput/u, what: 'hook output' },
  { name: 'permissionDecision', pattern: /permissionDecision\b/u, what: 'hook decisions' },
  { name: 'hooks.json', pattern: /hooks\.json/u, what: 'hooks reading' },
  { name: 'disable-model-invocation', pattern: /disable-model-invocation/u, what: 'frontmatter' },
  { name: 'allowed-tools', pattern: /allowed-tools/u, what: 'frontmatter' },
  { name: 'SKILL.md', pattern: /SKILL\.md/u, what: 'skill reading' },
  { name: 'plugin.json', pattern: /plugin\.json/u, what: 'manifest reading' },
  { name: '.mcp.json', pattern: /\.mcp\.json/u, what: 'MCP config reading' },
  { name: 'headersHelper', pattern: /headersHelper/u, what: 'MCP headers helper' },
  { name: 'force-for-plugin', pattern: /force-for-plugin/u, what: 'plugin settings' },
] as const

/** The code with every backslash escape reduced to the character it escapes. */
const unescaped = (code: string) => code.replace(/\\(.)/gsu, '$1')

const SEMANTICS_SCOPES = ['apps/api/src/', 'apps/ui/src/', 'packages/']

export const X6_NO_PLUGIN_SEMANTICS: Rule = {
  id: 'X6',
  fix: 'ask the Claude Code CLI through apps/api/src/features/claude-plugins/ instead of spelling the plugin format here',
  detect(sources) {
    const found: string[] = []
    for (const source of sources) {
      if (!SEMANTICS_SCOPES.some((root) => source.file.startsWith(root)) || isTest(source.file))
        continue
      const code = unescaped(source.code)
      for (const marker of MARKERS)
        if (marker.pattern.test(code))
          found.push(`${source.file} spells ${marker.name} (${marker.what})`)
    }
    return found
  },
}
