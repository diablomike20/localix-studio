import type { AgentTool } from './agent-tool'
import type { BackendSubsystem } from './subsystem'

/** Value returned by a native mini app's `register(ctx)` entry point. */
export interface MiniAppRegistration {
  /** Served to the agent through Localix's MCP server, each name prefixed by the app. */
  tools?: AgentTool[]
  backend?: BackendSubsystem | BackendSubsystem[]
}
