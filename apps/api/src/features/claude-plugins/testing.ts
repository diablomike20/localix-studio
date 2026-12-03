import type { ClaudeRunResult, RunClaude } from './cli'

/** A marketplace Claude Code knows, as `claude plugin marketplace list --json` prints it. */
export interface FakeMarketplace {
  name: string
  source: string
  repo?: string
  path?: string
  installLocation: string
}

/** A plugin Claude Code has installed, as `claude plugin list --json` prints it. */
export interface FakeInstall {
  id: string
  version: string
  scope: 'user' | 'project' | 'local' | 'managed'
  enabled: boolean
  projectPath?: string
}

const ok = (stdout = JSON.stringify({ outcome: 'ok' })): ClaudeRunResult => ({
  code: 0,
  stdout,
  stderr: '',
})
const failed = (message: string): ClaudeRunResult => ({
  code: 1,
  stdout: JSON.stringify({ outcome: 'error', message }),
  stderr: '',
})

/**
 * CLAUDE CODE'S PLUGIN COMMANDS IN MEMORY, for the provider's tests: the marketplaces it knows and
 * the plugins it installed, changed by the commands the provider runs, each call recorded with the
 * folder it ran in. `missing` answers as a shell does when no `claude` is on the PATH.
 */
export function fakeClaude(
  opts: {
    known?: FakeMarketplace[]
    installed?: FakeInstall[]
    missing?: boolean
    /** What an added marketplace is called and where Claude Code keeps it, by what was added. */
    adds?: Record<string, FakeMarketplace>
    /** Installs that fail, with Claude Code's message, by `name@marketplace`. */
    failing?: Record<string, string>
  } = {},
) {
  const known = [...(opts.known ?? [])]
  const installed = [...(opts.installed ?? [])]
  const calls: Array<{ args: string; cwd: string }> = []
  let hold: Promise<void> | null = null

  const scopeOf = (args: readonly string[]) => {
    const at = args.indexOf('--scope')
    return (at >= 0 ? args[at + 1] : 'user') as FakeInstall['scope']
  }
  const matches = (install: FakeInstall, id: string, scope: string, cwd: string) =>
    install.id === id &&
    install.scope === scope &&
    (scope === 'user' || install.projectPath === cwd)

  const run: RunClaude = async (args, { cwd }) => {
    calls.push({ args: args.join(' '), cwd })
    if (opts.missing) return { code: 127, stdout: '', stderr: 'claude: command not found' }
    const [group, verb, third] = args
    if (group !== 'plugin') return failed('not a plugin command')
    if (verb === 'marketplace') {
      if (third === 'list') return ok(JSON.stringify(known))
      if (third === 'update') return ok()
      if (third === 'add') {
        const added = opts.adds?.[args[3]!]
        if (!added) return failed(`No marketplace at ${args[3]}`)
        known.push(added)
        return ok()
      }
      if (third === 'remove') {
        const at = known.findIndex((it) => it.name === args[3])
        if (at < 0) return failed(`No marketplace ${args[3]}`)
        known.splice(at, 1)
        return ok()
      }
    }
    if (verb === 'list') return ok(JSON.stringify(installed))
    const id = third!
    const scope = scopeOf(args)
    if (verb === 'install') {
      if (hold) await hold
      const marketplace = id.split('@')[1]
      if (!known.some((it) => it.name === marketplace))
        return failed(`Marketplace ${marketplace} not found`)
      if (opts.failing?.[id]) return failed(opts.failing[id]!)
      installed.push({
        id,
        version: '1.0.0',
        scope,
        enabled: true,
        ...(scope === 'user' ? {} : { projectPath: cwd }),
      })
      return ok()
    }
    const found = installed.find((install) => matches(install, id, scope, cwd))
    if (!found) return failed(`${id} is not installed in ${scope} scope`)
    if (verb === 'uninstall') installed.splice(installed.indexOf(found), 1)
    else if (verb === 'enable' || verb === 'disable') found.enabled = verb === 'enable'
    else if (verb === 'update') found.version = '2.0.0'
    return ok()
  }

  return {
    run,
    calls,
    known,
    installed,
    /** Hold installs until the returned release is called: a job seen while it runs. */
    holdInstalls(): () => void {
      let release!: () => void
      hold = new Promise((resolve) => (release = resolve))
      return () => {
        hold = null
        release()
      }
    },
  }
}
