export type { App } from './app'
export {
  LOCALIX_API_PRODUCT_ID,
  LOCALIX_API_PROTOCOL_VERSION,
  type LocalixRuntimeInfo,
} from './lib/runtime-protocol'

// Value re-export (single source of truth): the largest request body the server accepts. The UI
// needs the NUMBER, not just the rule — a 413 from Bun carries an empty body, so the only way a user
// learns why a drop failed is a client-side check that names the limit.
export { MAX_REQUEST_BODY_BYTES, formatByteLimit } from './lib/request-limits'

// The header the browser transport sends on every write, so the server's local-origin guard and
// the client cannot spell it differently (`lib/client-header.ts`).
export { LOCALIX_CLIENT_HEADER, LOCALIX_CLIENT_HEADER_VALUE } from './lib/client-header'

// ONE capability change — the unit `POST /rpc/capabilities/rules/apply` applies.

export type {
  LspServerState,
  LspServerStatus,
  LspDiagnostic,
  LspRelatedInformation,
  LspPosition,
  LspHoverInfo,
  LspCompletionItem,
  LspSignatureHelp,
  LspInlayHint,
  LspColorInfo,
  LspDocumentSymbol,
  LspDocumentHighlight,
  LspRange,
  LspCodeAction,
  LspCodeActionCommand,
  CodeLocation,
  CodeReference,
  WorkspaceSymbol,
  RenamePrepare,
  RenameResult,
} from './features/lsp'

// Plugins and mini apps: their records, presentation helpers and store (`client-extensions.ts`).
export * from './client-extensions'

export type {
  Project,
  CreateProjectRequest,
  ResolveProjectByPathRequest,
  ResolveProjectByPathResponse,
  UpdateProjectRequest,
} from './features/projects/contracts'
export type {
  UserProfile,
  UpdateUserProfileRequest,
  UiSettings,
  UiSettingsPatch,
  EditorSettings,
  EditorSettingsPatch,
} from './features/user/contracts'
export {
  EDITOR_SETTINGS_MAX_SERIALIZED_CHARS,
  UI_SETTINGS_MAX_SERIALIZED_CHARS,
} from './features/user/profile-limits'
// Domain plugin contracts are intentionally not re-exported by the host client.
export type {
  CreateSecretRequest,
  RotateSecretRequest,
  SecretBinding,
  SecretMeta,
  UpdateSecretMetadataRequest,
  VaultAuditEntry,
  VaultItemSource,
  VaultItemType,
  VaultVersionMeta,
} from './features/secrets/contracts'
export { VAULT_ITEM_TYPES, VAULT_ITEM_TYPE_DEFINITIONS } from './features/secrets/contracts'
export type { SearchHit, SearchQuery, SearchProvider } from '@localixai/mini-app-sdk/backend'
export type {
  SearchRequest,
  SearchResponse,
  SearchGroup,
  SearchErrorResponse,
} from './features/search/contracts'

export type {
  CreateTerminalRequest,
  TerminalInfo,
  TerminalClientFrame,
  TerminalServerFrame,
} from './features/terminal/contracts'

export type { ShellCommandStatusDto } from './features/shell-command/contracts'

export type {
  DirEntry,
  DirListing,
  FileContentMatch,
  FileContentResponse,
  FileContentSearchResult,
  FileDeleteResponse,
  FileEntryResponse,
  FileSearchEntry,
  FileSearchMode,
  FileSearchResult,
  FileSearchType,
  FileUndoResponse,
  FileWriteResponse,
} from './features/files/contracts'

export type { WorkspaceEvent } from './features/realtime/workspace-events'
export type { MiniAppContributionsResponse, MiniAppRecord } from './features/mini-apps/contracts'
export type { MiniAppViewSpec } from './features/mini-apps/contracts-contributions'
