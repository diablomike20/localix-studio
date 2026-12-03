/**
 * Workbench UI contribution surface — the contracts a mini app's `ui/register.tsx`
 * compiles against. The host (`apps/ui`) implements the registries and passes a
 * {@link MiniAppUiHost} into `registerUi(host)`. What `registerUi` registered the host takes back
 * by owner when the mini app is disabled or replaced; a module may also export `disposeUi()`,
 * called before that, for what the host cannot see — its own timers, listeners and sockets.
 */
export type {
  IconComponent,
  MiniAppOwnedContribution,
  RailSectionContribution,
  RailViewletContribution,
  ProjectSurface,
  ProjectSurfaceContribution,
  ProjectSurfaceProps,
  WorkItemKindContribution,
  WorkItemSlotContribution,
  WorkItemAgentContext,
  WorkItemLike,
} from './contrib'
export { enqueueMicrotask, type MicrotaskHost } from './microtask'
export type { SearchDomainContribution, SearchDomainScope } from './search'
export type {
  UiAnchorContribution,
  UiAnchorCommand,
  UiAnchorFile,
  UiAnchorInspector,
  UiAnchorNode,
  UiAnchorOpenResult,
  UiAnchorOverlay,
  UiAnchorOverlayParam,
  UiAnchorProject,
  UiAnchorRailSection,
  UiAnchorSettings,
  UiAnchorWorkItem,
  UiAnchorWorkItemFocus,
  UiNavigationAction,
  UiNavigationOutput,
  UiNavigationSuggestions,
} from './anchors'
export {
  isUiNavigationAction,
  isUiNavigationOutput,
  isUiNavigationSuggestions,
  localixResourceUri,
  localixUiUri,
  localixUri,
  parseLocalixUri,
  settingsEntityAnchor,
  settingsEntityUiUri,
  settingsUiUri,
} from './anchors'
export { localixUriNamespace, parseLocalixResourceUri } from '../resource'
export type { AddressableResource, ParsedLocalixResourceUri } from '../resource'
export type { LocalixUiPrimitive, LocalixUriPrimitive, ParsedLocalixUri } from '../navigation'
export {
  defineContextualUiSurface,
  defineUiLocation,
  defineUiMutation,
  isContextualUiSurface,
} from './locations'
export type {
  ResolvedUiLocation,
  UiContextualExposure,
  UiContextualSurfaceDeclaration,
  UiContextualSurfaceInput,
  UiLocationArgs,
  UiLocationContribution,
  UiLocationDescriptor,
  UiLocationEffect,
  UiLocationExposure,
  UiLocationParamDefinition,
  UiLocationParamSchema,
  UiLocationPresentation,
  UiMutationContribution,
  UiSurfaceCatalogEntry,
  UiSurfaceCatalogSnapshot,
  UiSurfaceKind,
} from './locations'
export {
  UI_LOCATION_DEFAULT_ARRAY_MAX,
  UI_LOCATION_DEFAULT_STRING_MAX,
  UI_LOCATION_QUERY_ENTRY_LIMIT,
  buildUiLocationUri,
  isValidUiLocationParamSchema,
  isValidUiMutationBaseUri,
  normalizeUiLocationBaseUri,
  parseUiLocationArgs,
} from './locations'
export type {
  FileEditorContribution,
  FileEditorEnhancerContribution,
  FileEditorEnhancerProps,
  FileEditorProps,
  FileTreeDecoration,
  FileTreeDecorationContribution,
  FileTreeDecorationIndex,
} from './editors'
export type { DedicatedViewerType, FileViewerKind } from './file-types'
export {
  CSV_CONTENT_TYPE,
  DOCX_CONTENT_TYPE,
  ODT_CONTENT_TYPE,
  PDF_CONTENT_TYPE,
  PPTX_CONTENT_TYPE,
  XLSX_CONTENT_TYPE,
  fileExtension,
} from './file-types'
export type {
  MenuActionEntry,
  MenuEntry,
  MenuHeaderEntry,
  MenuSeparatorEntry,
  MenuSubmenuEntry,
  StatusItemContribution,
  StatusItemState,
  StatusMetric,
  StatusTone,
} from './status-items'
export { STATUS_ITEM_PLACEMENTS } from './status-items'
export { tonedIcon } from './toned-icon'
export type { StatusMenuListOptions } from './status-menu'
export { STATUS_MENU_LIST_LIMIT, statusMenuList } from './status-menu'
export type { FileIconData, MiniAppUiHost } from './host'
export type { CommentActionContribution, CommentBatch } from './comment-actions'
export type { ActionContext, ActionContribution, ActionTarget } from './actions'
export { ActionSurfaceProvider, useActionSurface } from './action-context'
export {
  acknowledgeInline,
  bindMiniAppUiToast,
  miniAppNotificationCallSite,
  runMiniAppAction,
  toast,
} from './notifications'
export type {
  MiniAppProblemsOptions,
  MiniAppToast,
  MiniAppToastId,
  MiniAppToastOptions,
} from './notifications'
export { useProblemReport } from './use-problem-report'
// Prerequisite recovery (Install / Start) has its own subpath, `./ui/prerequisite-recovery`, and the
// shape its own, `./prerequisite`: the barrel is past its byte ceiling, and every mini app pays it.
export type { OwnedProblemReport } from './use-problem-report'
export {
  problemConsequenceLabel,
  problemKey,
  problemReportDedupeKey,
  problemReportTitle,
  problemSeverity,
  problemSubjectKey,
  sortProblems,
  worstProblemSeverity,
} from './problems'
export type {
  Problem,
  ProblemConsequence,
  ProblemLocation,
  ProblemRecovery,
  ProblemReport,
  ProblemRequest,
  ProblemSeverity,
  ProblemSubject,
} from './problems'
export { cn, clamp } from './classes'
export { HOST_THEME_VARIABLES, hostThemeVariablesToCss, readHostThemeVariables } from './theme'
export type { HostThemeVariable, HostThemeVariables } from './theme'
export { ResultCountStatus, type ResultCountStatusProps } from './result-count-status'
export { downloadChartPng, downloadChartSvg } from './chart-export'
export { ChartView } from './charts/ChartView'
export {
  bindMiniAppUiComponents,
  FileTab,
  Input,
  ProblemLine,
  TableGrid,
  Textarea,
} from './components'
export type {
  MiniAppEditorCompletionItem,
  MiniAppEditorPosition,
  MiniAppEditorRunContext,
  MiniAppFileTabProps,
  MiniAppInputProps,
  MiniAppStagedTableChanges,
  MiniAppTableGridProps,
  MiniAppTextareaProps,
  MiniAppUiComponents,
  EditorRunContext,
} from './components'
export {
  Segmented,
  SegmentedControl,
  SegmentedControlItem,
  SegmentedRadioGroup,
} from './segmented-control'
export type {
  SegmentedRadioGroupProps,
  SegmentedRadioOption,
  SegmentedRadioSize,
  SegmentedVariant,
} from './segmented-control'
export { DistributionChart, TrendChart } from './stats-charts'
export type { ChartPoint } from './stats-charts'
export { groupComments, useComments, useScopeComments } from './comments'
export type { Comment, CommentAnchor } from './comments'
export { miniAppCommandBus } from './commands'
export type { MiniAppCommandEvent, MiniAppCommandFrame, MiniAppCommandReply } from './commands'
export { copyText, useCopied } from './interactions'
export { setCompactDragImage } from './drag-image'
export type { StorageReader, StorageWriter } from './storage'
export { loadJSON, loadString, saveJSON, saveString } from './storage'
export type { PathTreeDir, PathTreeItem, PathTreeLeaf, PathTreeNode } from './path-tree'
export { buildPathTree, folderPaths } from './path-tree'
export type { TableCopyColumn } from './table'
export type { MiniAppUiTransport } from './transport'
export {
  MiniAppApiError,
  assertMiniAppResponse,
  bindMiniAppUiTransport,
  cleanMiniAppQuery,
  miniAppApiFetch,
  miniAppErrorDetail,
  miniAppApiUrl,
  postMiniAppJson,
  unwrapMiniAppResponse,
} from './transport'
// The whole runtime vocabulary, not a hand-maintained list of it. Every added door used to need
// an edit here too, and the list silently fell behind more than once — `MiniAppOpenFileRequest` was
// declared, exported from `./ui/runtime`, and missing from this barrel.
export type * from './runtime'
export {
  bindMiniAppUiRuntime,
  miniAppClipboard,
  miniAppExternal,
  miniAppFiles,
  miniAppProjects,
  miniAppRealtime,
  miniAppSecrets,
  miniAppTerminal,
  miniAppWorkspace,
} from './runtime'
export type { VisiblePollingOptions } from './visibility'
export {
  WorkItemVisibilityProvider,
  useElementVisible,
  useInfiniteScroll,
  useVisiblePolling,
  useWorkItemVisible,
} from './visibility'
// Mini app UI bridge protocol v1 — the postMessage contract for sandboxed
// (third-party) mini app iframes. Types + framework-free runtime helpers shared
// by the host and mini app sides.
export {
  MINI_APP_UI_BRIDGE_MARKER,
  MINI_APP_UI_BRIDGE_VERSION,
  createBridgeRequests,
  errorMessage,
  invokeMessage,
  isInvokePayload,
  isMessageFromWindow,
  isMiniAppBridgeMessage,
  readyMessage,
  resultMessage,
  themeMessage,
} from './bridge'
export type {
  AcquireLocalixApi,
  BridgeRequests,
  MiniAppBridgeErrorPayload,
  MiniAppBridgeInvokePayload,
  MiniAppBridgeMessage,
  MiniAppBridgeMessageType,
  MiniAppBridgeThemePayload,
  MiniAppUiApi,
  MiniAppUiInvokeOptions,
} from './bridge'
