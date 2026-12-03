import { assertOk, cleanQuery, client, unwrap } from './internal'
import type { MiniAppContributionsResponse } from './contracts'

/**
 * Mini apps (`/rpc/mini-apps`): what their screens and commands call, their icons, marketplaces and
 * installs. Switching one on or off and removing it go through the Store; a write answers with no
 * body, and the `mini-apps` resource poke tells every surface to re-read. Spread into
 * `backendClient`.
 */
export const miniAppsApi = {
  /** Everything a project's mini apps contribute: their records, screens and commands. */
  async fetchMiniAppContributions(projectId: string | null): Promise<MiniAppContributionsResponse> {
    return unwrap(
      await client.rpc['mini-apps'].contributions.$get({
        query: cleanQuery({ projectId: projectId ?? undefined }),
      }),
    )
  },

  /** One enabled view's sandboxed HTML. */
  async getMiniAppViewHtml(
    app: string,
    viewId: string,
    opts?: { projectId?: string | null },
  ): Promise<string> {
    const json = await unwrap(
      await client.rpc['mini-apps'].views[':app'][':id'].$get({
        param: { app, id: viewId },
        query: cleanQuery({ projectId: opts?.projectId }),
      }),
    )
    return json.html
  },

  /** Host-brokered call from a sandboxed surface to its owning mini app's backend. */
  async invokeMiniAppUiAction(input: {
    app: string
    projectId?: string | null
    viewId: string
    action: string
    payload?: unknown
  }): Promise<unknown> {
    const json = await unwrap(
      await client.rpc['mini-apps']['ui-actions'].invoke.$post({
        json: {
          app: input.app,
          viewId: input.viewId,
          action: input.action,
          ...(input.projectId ? { projectId: input.projectId } : {}),
          ...(input.payload !== undefined ? { payload: input.payload } : {}),
        },
      }),
    )
    return json.result
  },

  /**
   * An installed mini app's own icon file, as the host serves it from its manifest; `null` when
   * it names none. The body is the picture's bytes, so it is read as a blob, not through `unwrap`.
   */
  async getMiniAppIcon(app: string): Promise<Blob | null> {
    const response = await client.rpc['mini-apps'][':app'].icon.$get({
      param: { app },
      query: {},
    })
    return response.ok ? response.blob() : null
  },

  /** Queue an install; its progress arrives as `store` pokes. */
  async installMiniApp(name: string, opts?: { acceptUnverified?: boolean }): Promise<void> {
    await assertOk(await client.rpc['mini-apps'].store.install.$post({ json: { name, ...opts } }))
  },

  /** The marketplaces the store reads, the built-in ones first, as the Store's sources name them. */
  async listMiniAppMarketplaces(): Promise<{ name: string; url: string; builtIn: boolean }[]> {
    const { sources } = await unwrap(await client.rpc.store.sources.$get())
    return sources.flatMap((source) =>
      source.kind === 'mini-app'
        ? [{ name: source.label, url: source.url, builtIn: source.builtIn }]
        : [],
    )
  },
}
