/** Rows rendered beyond the viewport on each side under virtualization, when unset. @internal */
export const DEFAULT_OVERSCAN = 10

/**
 * The row height (px) that a windowed body assumes until a row measures (see
 * `useGridRowHeight`). It sets only the count of rows in the first window. @internal
 */
export const FIRST_ROW_ESTIMATE = 40

/**
 * The height of a row of one line, as a CSS length (see `k.table`). It adds
 * the block padding of a cell, the line height of the cell that reads it, and
 * the bottom rule of an outlined table. A row with taller content, such as a
 * badge, is taller. @internal
 */
export const GRID_ROW_PITCH = 'calc(var(--grid-row-padding) + 1lh + var(--table-rule))'

/**
 * The height of a row that holds a detail expander, as a CSS length. It is the
 * height of a row of one line, with a bare icon button in place of the line
 * when the button is taller. @internal
 */
export const GRID_EXPANDER_ROW_PITCH =
	'calc(var(--grid-row-padding) + max(1lh, var(--grid-row-control)) + var(--table-rule))'

/**
 * The selector for the grid's cursor tab stop. A client-grouped grid is a
 * `treegrid`, and every other grid with a cursor is a `grid`. @internal
 */
export const GRID_ROLE = '[role="grid"], [role="treegrid"]'

/**
 * A stable empty row set. An inactive total, and an aggregate cell with no
 * rows, hold its identity. @internal
 */
export const NO_ROWS: never[] = []

/** Stable empty key set, the default of a key-set prop that is not given. Read-only; toggles copy it. @internal */
export const EMPTY_SET: Set<string | number> = new Set()

/** Rows per page when {@link GridPaginationOptions} omits a `defaultValue`/`value` page size. @internal */
export const DEFAULT_PAGE_SIZE = 10

/** Initial width (px) for a resizable column without a parseable `width`. @internal */
export const DEFAULT_COLUMN_SIZE = 150

/**
 * Seed width (px) the selection-checkbox column holds in the fixed (resizable)
 * layout when it sets no `width`, until the autosizer measures its content. It
 * is near the checkbox, instead of the {@link DEFAULT_COLUMN_SIZE} a width-less
 * column would otherwise take. The non-resizable auto layout sizes the column
 * to its content via `w-px`, so this seeds only the fixed-layout colgroup.
 *
 * @internal
 */
export const SELECT_COLUMN_SIZE = 48

/**
 * Seed width (px) the row drag-handle column holds in the fixed (resizable)
 * layout when it sets no `width`, until the autosizer measures its content. It
 * is near the grip, like {@link SELECT_COLUMN_SIZE} for the checkbox. The
 * non-resizable auto layout sizes it to content via `w-px`, so this seeds only
 * the fixed-layout colgroup.
 *
 * @internal
 */
export const DRAG_HANDLE_COLUMN_SIZE = 44

/**
 * Seed width (px) the row-expander column holds in the fixed (resizable)
 * layout when it sets no `width`, until the autosizer measures its content. It
 * is near the disclosure chevron, like {@link DRAG_HANDLE_COLUMN_SIZE} for the
 * grip. The non-resizable auto layout sizes it to content via `w-px`, so this
 * seeds only the fixed-layout colgroup.
 *
 * @internal
 */
export const EXPANDER_COLUMN_SIZE = 44

/**
 * Floor (px) a resizable column can shrink to when it sets no `minWidth`. The fit
 * layout writes it on the `<table>` (`FIT_TABLE_STYLE`), and `k.fit.floor` reads it.
 * @internal
 */
export const DEFAULT_MIN_COLUMN_SIZE = 40

/**
 * Cap (px) on a column's auto-measured content width, so one runaway cell can't
 * starve its siblings. The autosizer holds others at their floor and overflows,
 * rather than squishing. A column's own `maxWidth` overrides this: an explicit
 * ceiling is a deliberate choice. The fit layout writes it on the `<table>`
 * (`FIT_TABLE_STYLE`), and `k.fit.cap` reads it.
 *
 * @internal
 */
export const DEFAULT_CONTENT_MAX = 480

/**
 * Text room (px) the autosizer reserves beyond a header's affordance icons for
 * a multi-word or non-string title. It is enough for a few characters and the
 * ellipsis, so such a header can truncate. A single-word title instead reserves
 * its full width (it never truncates); see the column measurer.
 *
 * @internal
 */
export const HEADER_TRUNCATE_ALLOWANCE = 24

/** Pixels a keyboard arrow nudges a column resize handle. @internal */
export const COLUMN_RESIZE_STEP = 16

/** Pixels a keyboard PageUp/PageDown jumps a column resize handle: a coarse step over the arrow nudge. @internal */
export const COLUMN_RESIZE_PAGE_STEP = 64

/** Fallback rows for a PageUp/PageDown cursor jump when the viewport or row height cannot be measured. @internal */
export const NAV_PAGE_STEP = 10

/** Debounce (ms) before the live region speaks a cell range, so a held Shift+arrow speaks once when it stops. @internal */
export const GRID_RANGE_ANNOUNCE_MS = 300

/** Debounce (ms) before the busy live region announces a settled row count, so a fast filter/search doesn't chatter. @internal */
export const GRID_STATUS_DEBOUNCE_MS = 150

/**
 * Debounce (ms) the quick-search field waits after the last keystroke before
 * the client view of the grid filters the rows. A fast typist thus settles into one
 * O(rows × columns) filter pass.
 *
 * @internal
 */
export const GRID_SEARCH_DEBOUNCE_MS = 200

/**
 * Placeholder skeleton rows shown under an expanded {@link GridGroupBy.manual}
 * group while its children load. A group opens instantly on expand, and these
 * fill it until the consumer's `onGroupExpand` fetch feeds the children back. A
 * single loading line stands in for the whole group, whatever its size (server
 * grouping exists precisely because a group can be enormous). An empty group
 * (backend `count` of 0) shows none.
 *
 * @internal
 */
export const MANUAL_GROUP_PLACEHOLDER_ROWS = 1

/**
 * Placeholder skeleton rows the grid's whole-body loading state draws (one
 * `TextSkeleton` per column). A single bar reads as "loading" without
 * pretending to a row count the data hasn't set yet. @internal
 */
export const GRID_LOADING_ROWS = 1

/**
 * Zero cell padding as an inline style: highest specificity, so it clears the
 * density padding of the `td`. Hoisted so every consumer shares one
 * object.
 *
 * @internal
 */
export const NO_PADDING = { padding: 0 } as const
