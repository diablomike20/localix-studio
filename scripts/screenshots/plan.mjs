// A shot is evidence for a user action, never decoration for every document.
export const capturePlan = {
  'browser/agent-preview': {
    guide: 'features/visual-feedback.md',
    purpose: 'Live local preview after a real release-review action beside the chat',
    scenario: 'browser-preview',
  },
  'browser/visual-feedback-comment': {
    guide: 'features/visual-feedback.md',
    purpose: 'A preview comment reopened from its element, numbered, to edit or delete',
    scenario: 'visual-feedback',
  },
  'workspace/terminal-error': {
    guide: 'features/workspace.md',
    purpose: 'A failed terminal retains its output without a footer and restarts from its tab menu',
    scenario: 'terminal-error',
  },
  'settings/section-picker': {
    guide: 'features/settings.md',
    purpose: 'Settings search with the section tabs under it, the active tab in view',
    scenario: 'settings-strip',
    start: 'home',
  },
  'store/discover': {
    guide: 'features/mini-apps.md',
    purpose: 'Discover: Start here, rows by kind and the categories, from one answer',
    scenario: 'store-discover',
    start: 'home',
  },
  'store/mini-apps': {
    guide: 'features/mini-apps.md',
    purpose: 'The Mini apps shelf: tiles with a Get button, Open on the three installed',
    scenario: 'store',
    start: 'home',
  },
  'store/plugins': {
    guide: 'features/mini-apps.md',
    purpose: 'The Plugins shelf: a long list read a page at a time, a monogram for a missing icon',
    scenario: 'store-plugins',
    start: 'home',
  },
  'store/listing': {
    guide: 'features/mini-apps.md',
    purpose: 'One mini app’s page in the Store: screenshots and what is inside it',
    scenario: 'store-listing',
    start: 'home',
  },
  'store/consent': {
    guide: 'features/mini-apps.md',
    purpose: 'Get on a community plugin asks first: what runs, where from, and for whom',
    scenario: 'store-consent',
    start: 'home',
  },
  'store/sources': {
    guide: 'features/mini-apps.md',
    purpose: 'Sources with one Add source dialog that reads the address it is given',
    scenario: 'store-sources',
    start: 'home',
  },
  'store/search': {
    guide: 'features/mini-apps.md',
    purpose: 'Searching the Store: packages and what is inside them, with filters',
    scenario: 'store-search',
    start: 'home',
  },
  'store/search-wide': {
    guide: 'features/store.md',
    purpose: 'The Store alone in the window, searching: packages and what is inside them',
    scenario: 'store-search-wide',
    start: 'home',
  },
  'store/installed': {
    guide: 'features/mini-apps.md',
    purpose: 'The Library lists every install with its scope, version and enabled switch',
    scenario: 'store-installed',
    start: 'home',
  },
  'store/commands': {
    guide: 'features/mini-apps.md',
    purpose: 'The Commands shelf lists each command with the package it comes from',
    scenario: 'store-commands',
    start: 'home',
  },
  'workspace/command-palette': {
    guide: 'features/keyboard-shortcuts.md',
    purpose: 'Find a command from a populated workspace',
    scenario: 'palette',
  },
  'workspace/first-run': {
    guide: 'features/workspace.md',
    purpose: 'A first launch with no saved layout: panels collapsed and a new chat open',
    scenario: 'first-run',
    firstRun: true,
  },
  'workspace/editor-grid': {
    guide: 'features/workspace.md',
    purpose: 'Source and terminal tabs in one main column beside the chat',
    scenario: 'editor',
  },
  'workspace/hero': {
    guide: 'getting-started/what-is-localix.md',
    purpose: 'A real passing fixture test run beside the chat',
    scenario: 'editor',
  },
  'editor/completion': {
    guide: 'features/editor.md',
    purpose:
      'A TypeScript file with the language server’s completion list after channel., offering the properties and methods of the object, under the symbol breadcrumb',
    scenario: 'editor-completion',
    timeout: 120_000,
    preservePointer: true,
  },
}
export const retainedShots = {
  'plugins/agent-build': 'Working checklist fixture; extending/build-with-the-agent.md',
}
// Historical comparisons, theme demonstrations and transient boot states are not feature evidence.
export const archiveOnly = [
  'workspace/workbench-before',
  'workspace/workbench-after',
  'workspace/workbench-light',
  'workspace/service-starting',
  'workspace/service-error',
  'workspace/board-shortcuts',
]
