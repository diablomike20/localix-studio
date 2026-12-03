/**
 * The canonical accent style for the SELECTED / keyboard-active row in a
 * list-picker (quick-open, command palette, a search scope, …). Uses the
 * sidebar-accent surface instead of a flat grey, so selection reads clearly in
 * both light and dark.
 *
 * cmdk-based palettes encode this on the shared `CommandItem` primitive
 * (`shared/ui/command.tsx`) via `data-selected:` variants; non-cmdk menus that
 * track their own active index apply this constant directly.
 */
export const SELECTED_ROW = 'lx-selected-row bg-sidebar-accent text-sidebar-foreground'
