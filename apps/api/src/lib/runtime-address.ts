import { loadEnv, type AppEnv } from './env'

/**
 * This instance's locally-reachable address: the bind host normalized to one a same-machine
 * caller can dial, with the port. Anything that hands a local caller a way to reach us resolves it
 * here.
 */

export interface RuntimeAddress {
  /** Loopback-normalized host reachable by callers on the same machine. */
  host: string
  /** The listen port. */
  port: number
  /** Absolute origin, e.g. `http://127.0.0.1:5051`. */
  baseUrl: string
}

/** Convert a bind host into the host local clients can dial. */
export function dialableRuntimeHost(host: string): string {
  return host === '0.0.0.0' || host === '::' || host === '[::]' ? '127.0.0.1' : host
}

/** Format one canonical, IPv6-safe local origin for descriptors, hooks and prompts. */
export function dialableRuntimeBaseUrl(host: string, port: number): string {
  const dialable = dialableRuntimeHost(host)
  const formatted = dialable.includes(':') && !dialable.startsWith('[') ? `[${dialable}]` : dialable
  return `http://${formatted}:${port}`
}

/** Whether an endpoint origin is dialable through the exact host a client embeds. */
export function runtimeBaseUrlMatchesHost(baseUrl: string, requiredHost: string): boolean {
  try {
    return new URL(baseUrl).hostname === dialableRuntimeHost(requiredHost)
  } catch {
    return false
  }
}

/**
 * Resolve this instance's locally-reachable address from env. A wildcard bind
 * (`0.0.0.0` / `::`) is normalized to loopback so a same-machine caller always
 * gets a usable host — a wildcard is a bind address, not a dial address.
 */
export function resolveRuntimeAddress(env: AppEnv = loadEnv()): RuntimeAddress {
  const host = dialableRuntimeHost(env.HOST)
  return { host, port: env.PORT, baseUrl: dialableRuntimeBaseUrl(host, env.PORT) }
}
