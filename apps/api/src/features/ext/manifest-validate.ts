/**
 * Pure validation primitives for extension manifests, used by the mini app validator and load
 * gate (`features/mini-apps/validate.ts`, `loadable.ts`). Node-only (no UI imports).
 */

// ---------------------------------------------------------------------------
// API version compatibility
// ---------------------------------------------------------------------------

/**
 * Check a manifest's `apiVersion` against the host's supported version.
 * - Missing → push a warning (nudge to add it; assumed compatible).
 * - Newer than host → push an error (host can't satisfy the contract).
 *
 * @param kind   Human-readable noun for the manifest type ("Mini app")
 * @param hostVersion  The version constant this host implements.
 * @param declaredApi  The raw `apiVersion` from the manifest (may be undefined).
 * @param errors  Array to push errors into (mutated in place).
 * @param warnings  Array to push warnings into (mutated in place).
 */
export function checkApiVersion(
  kind: string,
  hostVersion: number,
  declaredApi: number | undefined,
  errors: string[],
  warnings: string[],
): void {
  const tooNew = apiVersionTooNew(kind, hostVersion, declaredApi)
  if (declaredApi === undefined) {
    warnings.push(
      `Manifest declares no apiVersion — assuming ${hostVersion}. Add "apiVersion": ${hostVersion}.`,
    )
  } else if (tooNew) {
    errors.push(tooNew)
  }
}

/**
 * Why a manifest cannot be satisfied by this host, or null when it can — the single source of the
 * incompatibility MESSAGE, so the diagnostics text and the load gate that refuses the mini app
 * cannot drift apart. {@link checkApiVersion} reports it; `mini-apps/loadable.ts` enforces it.
 */
export function apiVersionTooNew(
  kind: string,
  hostVersion: number,
  declaredApi: number | undefined,
): string | null {
  if (declaredApi === undefined || declaredApi <= hostVersion) return null
  return `${kind} targets API v${declaredApi}, but this host implements v${hostVersion}. Update the host.`
}
