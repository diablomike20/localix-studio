/**
 * Backend mini app surface — everything a mini app's `register(ctx)` compiles against:
 * the context, its host services and the agent-tool contracts (served to the agent through
 * Localix's MCP server). The host (`apps/api`) implements these interfaces; mini apps only
 * consume the types.
 */
export type {
  MiniAppConfigValues,
  MiniAppContext,
  MiniAppProblem,
  MiniAppPathWatch,
  MiniAppRuntimeInfo,
  MiniAppUi,
  MiniAppUiDestination,
} from './context'
export type {
  MiniAppHostServices,
  MiniAppWakeOutcome,
  MiniAppWakeRequest,
  SecretConsumer,
  WorkspaceScopeHost,
  WorkspacesHost,
} from './host-services'
export type { MiniAppHelpers } from './helpers'
export { parseLocalixResourceUri, localixUriNamespace } from '../resource'
export type { AddressableResource, ParsedLocalixResourceUri } from '../resource'
export { safeFileKey } from './safe-file-key'
export { defineTypedError } from './typed-error'
export type {
  TypedDomainError,
  TypedDomainErrorClass,
  TypedDomainErrorOptions,
  TypedErrorInfo,
  TypedErrorKit,
} from './typed-error'
export { resolveExecutable, toolEnv, toolPath } from './executables'
export type { ToolPathOptions } from './executables'
export { isMissingExecutable } from '../prerequisite'
export type { Prerequisite, PrerequisiteState } from '../prerequisite'
export {
  bestFieldScore,
  normalizeSearchText,
  rankSearchCandidates,
  scoreSearchFields,
} from './search-match'
export type {
  RankedSearchResult,
  RankSearchOptions,
  SearchCandidate,
  SearchField,
  ScoreSearchOptions,
} from './search-match'
export { fnv1a32, fnv1aHex } from './fnv1a'
export { shellQuote } from '../shell-quote'
export {
  BINARY_SNIFF_LENGTH,
  fileExtension,
  hasBinarySignature,
  mediaTypeForExtension,
  mediaTypeForPath,
  mediaTypesFor,
} from '../media-types'
export { embeddedV4, ipv6ToBytes } from './ip-literal'
export {
  checkUrlSafety,
  isPrivateAddress,
  isPrivateIPv4,
  isPrivateIPv6,
  readBodyCapped,
} from './net-safety'
export { safeFetch, type SafeFetchOptions, type SafeFetchResult } from './safe-fetch'
export { classifyByAction, UNKNOWN_CALL_CLASS, widestCallClass } from './call-class'
export type { HostResolver, HttpFetch } from './net-safety'
export { PRIVATE_NETWORK_HOSTS, PUBLIC_NETWORK_HOSTS } from './net-safety-vectors'
export { DeadlineExceededError, withTimeout } from './timeout'
export { estimateTokens } from './tokens'
export {
  PROVIDER_TIMEOUT_MS,
  createSearchProviderRegistry,
  searchHitsOf,
  selectProviders,
} from './search-provider'
// The semantic index seam: sources, queries and the mini app host capability.
export type * from './semantic'
export type * from './changes'
export { SEMANTIC_GLOBAL_SCOPE } from './semantic'
// The problem shape a backend puts on the wire is the SAME one the UI renders — re-exported
// here so a server file never has to reach into the `ui/` half to name it.
export type { Problem, ProblemSeverity } from '../ui/problems'
export type {
  SearchFanOut,
  SearchHit,
  SearchProvider,
  SearchProviderAnswer,
  SearchProviderRegistry,
  SearchProviderResult,
  SearchQuery,
} from './search-provider'
export { ApiError, errorMessage, isApiError } from './errors'
export { defaultErrorHandler, jsonBody, jsonError, summarizeZodIssues } from './http'
export { routeValidator } from './route-validator'
export type {
  RouteValidationTarget,
  RouteValidator,
  RouteValidatorInput,
  RouteValidatorOptions,
} from './route-validator'
export type { BodySchema, ZodIssueBearer, ZodIssueLike, ZodIssueSummary } from './http'
export type {
  HostRouteContext,
  JsonErrorStatus,
  MiniAppRouteContext,
  MiniAppRouteScope,
} from './http'
export { hasSecretTokens, resolveSecretTokens } from './secret-interpolate'
export { atomicWriteFile, ensureParentDir, statIfExists } from './file-io'
export { resolveTargetPath } from './target-path'
export { createUserEntityStore } from './user-entity-store'
export type { EntityPatch, UserEntityStore, UserEntityStoreOptions } from './user-entity-store'
export {
  EXIT_DRAIN_MS,
  KILL_ESCALATION_MS,
  awaitBunChildGone,
  awaitChildGone,
  releaseChildPipes,
} from './child-exit'
export type { BunChild, ChildGone } from './child-exit'
export { readProcessOutput, readProcessOutputWithTimeout } from './process-output'
export type { KillablePipedProcess, PipedProcess, ProcessOutput } from './process-output'
export { createWsFrameConnection, createWsFrameRegistry } from './ws-frame-registry'
export type {
  WsFrameConnection,
  WsFrameContribution,
  WsFrameRegistration,
  WsFrameRegistry,
  WsFrameStreamContext,
} from './ws-frame-registry'
export { plural, pluralize } from './plural'
export { MAX_MODEL_CHARS, PREVIEW_ROWS, renderDocumentForModel } from './document-ports'
export type {
  DocExtractMetadata,
  DocExtractParams,
  DocExtractResult,
  DocExtractTable,
  DocExtractWindow,
  DocExtractText,
  DocGenerateFormat,
  DocGenerateParams,
  DocGenerateResult,
  DocumentExtractPort,
  DocumentGeneratePort,
  DocumentTextExtractor,
} from './document-ports'
export type { MiniAppOAuth, MiniAppOAuthLogin } from './oauth'
export { CAP_DOCUMENT_EXTRACT } from './capabilities'
export type { Capabilities, CapabilityKey, CapabilityShapes } from './capabilities'
export type { BackendSubsystem, MiniAppUiActionContext, MiniAppUiActionHandler } from './subsystem'
export type { MiniAppRegistration } from './registration'
export { createManifestOAuthAdapter } from './oauth-manifest'
export { pollDeviceCode } from './oauth-device-code'
export type { ManifestOAuthSpec } from './oauth-manifest'
export type { OAuthCredential } from './oauth-types'

// Agent-tool contracts a mini app types its tools against.
export type {
  AgentTool,
  AgentToolBehaviorHints,
  AgentToolContentPart,
  AgentToolError,
  AgentToolExecutionContext,
  AgentToolResult,
  CallClass,
  CallEffect,
} from './agent-tool'
export { defineAgentTool } from './agent-tool'
// The host's path containment, for a mini app that serves files from a folder of its own.
export {
  isAtOrUnder,
  isPathBelow,
  isPathWithin,
  isStrictlyUnder,
  resolveWithin,
  type ContainedPath,
} from '@localixai/path-containment'

export { createStoreChangeFeed, STORE_FEED_WINDOW_MS } from './store-change-feed'
export { createJsonStoreFeed, onStoreWrite, openJsonStore } from './json-store'
export type { JsonStore } from './json-store'
// The app layer: collections declared once, and the host's models each with a way out.
export { createMiniApp } from './app'
export type { MiniApp } from './app'
export { collectionFileSchema, defineCollection, openCollection } from './collection'
export type { Collection, CollectionSpec, CollectionWhere } from './collection'
export { askAgent } from './judgment'
export type { JudgmentScope } from './judgment'
export { askAgentForTurn } from './agent-turn'
export type { TableRef, Wake } from './agent-turn'
export { createTurnTable } from './turn-table'
export { tableAnswer } from './turn-routes'
export type { TurnGameState, TurnTable, TurnTableHosts, TurnTableOptions } from './turn-table'
export { seal } from './sealed'
export type { Sealed, SealedView } from '../sealed'

export { observeMutations } from './observe-mutations'
