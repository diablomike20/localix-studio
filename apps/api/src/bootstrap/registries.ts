import { createCapabilityRegistry } from '../features/ext/capability-registry'
import { createSubsystemRegistry } from '../features/ext/subsystem-contrib'
import { createWsFrameRegistry } from '../features/ext/ws-frame-registry'
import type { createLogger } from '../lib/logger'

export interface RegistriesPhaseInput {
  logger: ReturnType<typeof createLogger>
}

/** The open registries mini app backends contribute to, live, as they are enabled and disabled. */
export function createRegistriesPhase({ logger }: RegistriesPhaseInput) {
  // A backend mini app contributes a subsystem (routes, resource and search providers, shutdown)
  // through its `register()`; read by the shutdown handler and diagnostics.
  const subsystemRegistry = createSubsystemRegistry()
  // A subsystem's live-stream frames: a subscribe/unsubscribe command pair and a tagged stream the
  // realtime socket consults for commands it does not know.
  const wsFrameRegistry = createWsFrameRegistry()
  // Narrow ports a subsystem contributes and the core consumes; first wins per key.
  const capabilityRegistry = createCapabilityRegistry((msg) =>
    logger.warn({ event: 'mini_app_capability.warn', msg }),
  )
  // Trees under `localix://resource/<provider>`, from mini apps and the vault.
  return { subsystemRegistry, wsFrameRegistry, capabilityRegistry }
}

export type RegistriesPhase = ReturnType<typeof createRegistriesPhase>
