import type { ComponentProps, ReactNode } from 'react'
import type { ContextMenuEntry } from '../../components/context-menu/types'
import type { TooltipProp } from '../../components/tooltip/tooltip-prop'
import type { Aggregation } from '../../utilities/aggregate'
import type { QueryField, QueryFieldType, QueryGroup } from '../query/engine/types'
import type { GridExportAction } from './engine/grid-export/types'
import type { PinSide } from './engine/grid-pin/overrides'
import type { GridSortState } from './engine/grid-sort/state'
import type { GridEditCell, GridRowActionsContext } from './grid-editing-types'

/** The built-in per-column aggregation names. @see {@link GridColumn.aggregate} */
export type GridAggregation = Aggregation

/**
 * A column's aggregation: a built-in name reducing the column's numeric
 * values, or a function over the rows themselves. An aggregate spanning
 * several fields (a weighted ratio) needs row access, not one column's values.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridAggregate<T> = GridAggregation | ((rows: T[]) => unknown)

/**
 * The filter of a column, for {@link GridColumn.filterable}. Unavailable under
 * server-side filtering.
 */
export type GridColumnFilterOptions = {
	/**
	 * Editor the filter sheet uses for this column: a text input, a number
	 * input, a date picker, a boolean is-true/is-false toggle, or, for `select`, a
	 * checklist of values. The column's {@link GridColumn.value} must
	 * return a value the matching operators compare against: an ISO `YYYY-MM-DD`
	 * string for `date`, a boolean for `boolean`. A `number` filter's `between`
	 * bounds clamp to the `[min, max]` of the column's own values, among the rows
	 * that other filters leave. While {@link GridProps.infiniteScroll} has more rows
	 * to load, the bounds do not clamp to these values.
	 *
	 * The checklist has a search field, and shows the number of rows that hold
	 * each value, among the rows that other filters leave. A row matches when it
	 * holds one of the checked values. The query then has one `in` rule, so give
	 * `setOperators` to the field that a saved query parses with. Under
	 * {@link GridColumnFiltersOptions.manual} the checklist shows no counts,
	 * because the grid holds only the server page. It also shows none while
	 * {@link GridProps.infiniteScroll} has more rows to load.
	 * @defaultValue 'text'
	 */
	type?: QueryFieldType
	/**
	 * Options for a `select` {@link GridColumnFilterOptions.type}, which the
	 * checklist shows by their labels in this order. An option with a blank value
	 * does not show, because no rule matches a blank cell by its value. Omit to
	 * offer the column's own values instead, faceted from the data (the distinct
	 * {@link GridColumn.value}s among the rows other filters leave, sorted and
	 * de-duplicated). Each of these shows as the {@link GridColumn.cell} of the
	 * first row that holds it, and takes no press.
	 */
	options?: NonNullable<QueryField['options']>
}

/**
 * Context for a {@link GridColumn.aggregateCell} renderer: the aggregated `value`
 * and the `rows` it was computed over. That is a group's leaves on a group
 * row, and the whole filtered set on the grand total.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridAggregateCellContext<T> = {
	/** The column's aggregate over {@link GridAggregateCellContext.rows}. */
	value: unknown
	/** The rows behind the aggregate. */
	rows: T[]
}

/**
 * One column of a {@link Grid}: its id, header `title`, optional cell
 * renderer, and per-column flags for sorting, selection, actions, and
 * column-manager behavior.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridColumn<T> = {
	id: string | number
	/**
	 * The header content. The header cell takes its name from it. A column with
	 * no title is named by its `id`. A title that is not a string must hold
	 * text: an icon alone gives the header an empty name, so put the name in
	 * hidden text beside it, such as `<span className="sr-only">Actions</span>`.
	 * The labels that need a string, such as the sort button, the filter, and
	 * the export, use a string title, else the `id`.
	 */
	title?: ReactNode
	/**
	 * Content before the title, such as a status icon. It is the same slot as
	 * {@link GridColumn.suffix}, before the title.
	 */
	prefix?: ReactNode
	/**
	 * Content after the title, such as an info button that explains the
	 * column. It sits outside the sort button of a sortable column, so it can
	 * hold a control: a button in the sort button is not valid HTML. It is not
	 * part of the name of the header, and it does not truncate with the title.
	 * Keep the title a string, so that the sort button, the filter, and the
	 * export take their labels from it. The header of an expander or an
	 * actions column with no title, of a select column, and of a drag-handle
	 * column does not show it.
	 */
	suffix?: ReactNode
	/**
	 * Lets the user sort this data column. Set `false` to opt a column out;
	 * sorting flows through the grid's `sort` binding. A grid with server pages or
	 * infinite scroll sorts no column unless `sort` has an `onValueChange` or a
	 * `manual`.
	 * @defaultValue true
	 */
	sortable?: boolean
	/**
	 * Client-side comparator for this column, overriding the smart default (which
	 * already handles numbers, comma-grouped numbers, currency, percentages,
	 * dates, and natural string order). Receives two rows and returns a negative,
	 * zero, or positive number for ascending order; the grid flips it for
	 * descending. Runs under client sorting only: it is ignored when
	 * {@link GridSortOptions.manual} defers sorting to the consumer.
	 */
	sort?: (a: T, b: T) => number
	/**
	 * Adds a filter button to this column's header that opens a filter
	 * sheet (settled with Apply); requires {@link GridColumn.value}. `true` takes
	 * a text editor. A {@link GridColumnFilterOptions} is itself the opt-in, and
	 * chooses the editor and its options. A grid with server pages shows the
	 * button only when `columnFilters` has an `onValueChange` or a `manual`.
	 * @defaultValue false
	 */
	filterable?: boolean | GridColumnFilterOptions
	/**
	 * Marks this as the selection column; renders the row-select checkboxes
	 * instead of a cell value. Takes the width of the checkbox rather than a
	 * full data-column width; set {@link GridColumn.width} to override. Always
	 * frozen to the far left ahead of any left-{@link GridColumn.pinned | pinned}
	 * column once the grid pins a column. The checkboxes therefore stay anchored
	 * while the grid scrolls sideways. Until something is pinned it sits inline
	 * like any column.
	 */
	selectable?: boolean
	/**
	 * Renders per-row action controls (e.g. a menu) in this column's cell. The
	 * second argument carries the row's editing state and the two ways to end it. A
	 * save and a discard control can therefore live beside the row they act on.
	 *
	 * @remarks The column takes the width of its widest rendered controls and its
	 * title, and none of the spare width, so any number of controls fits. Set
	 * {@link GridColumn.width} to override. With no `title`, the header shows
	 * nothing and gives the column the hidden name "Actions", in the language of
	 * the reader.
	 */
	actions?: (row: T, context: GridRowActionsContext) => ReactNode
	/**
	 * Marks this as the row drag-handle column: renders a grip that drags its row
	 * to reorder it, rather than a cell value. Effective only while the grid is
	 * {@link GridProps.rowReorder | row-reorderable}. The handle is present but
	 * inert otherwise (and while a column sort orders the rows, since a manual
	 * order only holds against the natural order). Like {@link GridColumn.selectable}
	 * it is a non-data column (never sorted, filtered, resized, or column-reordered)
	 * and takes the width of the grip; set {@link GridColumn.width} to override.
	 */
	handle?: boolean
	/**
	 * Marks this as the row-expander column: renders a disclosure chevron that
	 * opens the row's master-detail panel, rather than a cell value. Effective
	 * only while the grid is {@link GridProps.expandable | expandable} (and the
	 * row passes {@link GridExpandableOptions.isRowExpandable}); inert otherwise. Like
	 * {@link GridColumn.selectable} it is a non-data column (never sorted,
	 * filtered, resized, or column-reordered) and takes the width of the
	 * chevron; set {@link GridColumn.width} to override. With no `title`, the
	 * header shows nothing and gives the column the hidden name "Details", in the
	 * language of the reader.
	 */
	expander?: boolean
	/** Renders the cell content for a row; defaults to nothing when omitted. */
	cell?: (row: T) => ReactNode
	/**
	 * Row property this column reads and writes while the grid is
	 * {@link GridProps.editable | editable} and the cell's row is in edit mode. A
	 * data column with a `field` (or an {@link GridColumn.editCell} slot) is
	 * editable. The editor the grid mounts is inferred from the field value's
	 * primitive type (string → text, number → number, boolean → yes/no listbox).
	 * A cell with no value takes the type of the first value in the column. A
	 * column that loses its last value keeps its type, and a column that never
	 * had a value gets a text editor. The committed value flows out
	 * through {@link GridEditableOptions.onCommit}.
	 */
	field?: keyof T
	/**
	 * Opts this data column out of editing in an {@link GridProps.editable | editable}
	 * grid: the cursor still visits its cells, but they never enter edit mode. Has
	 * no effect on a non-editable grid.
	 *
	 * @remarks In an editable grid, each cell that cannot enter edit mode carries
	 * `aria-readonly`. That is a cell of a `readOnly` column, and a cell of a
	 * column with no `field` and no `editCell`.
	 * @defaultValue false
	 */
	readOnly?: boolean
	/**
	 * Custom in-cell editor for an {@link GridProps.editable | editable} grid,
	 * superseding the primitive-typed editor the grid would otherwise infer.
	 * Receives the cell's value plus `onValueChange` / `commit` / `cancel`; render
	 * a control (select, date picker, currency input, …) and stage or commit the
	 * value through them.
	 *
	 * @remarks The grid stretches the control to the width of the cell, so the
	 * control needs no width of its own. To keep the width of the content, give
	 * the control `self-start`.
	 *
	 * While the browser sizes the columns, an open editor is content of its
	 * column, as the editor of the new-row slot is. The column is then at least
	 * as wide as the editor needs to show its value or its placeholder in full,
	 * with its frame and icons. A text field takes the width of its value
	 * (`field-sizing: content`). A browser without that property gives the field
	 * its default width. The grid reads the editors at load, as it reads the
	 * other cells. A new value moves no column.
	 *
	 * For long text, render a `Textarea` with `rows={1}` and `resize="auto"`. In
	 * the cell it shows one line, so the row keeps its height. With focus, it
	 * grows past the cell, as a text input does, when its text has more than
	 * one line or a line is wider than the cell. It grows down, or up from a
	 * row near the bottom of the scroll area, and a long line wraps at 28rem.
	 * The grown text area takes the height of its content in CSS
	 * (`field-sizing: content`). A browser without the property keeps the grown
	 * editor at the height of the cell, and the text area scrolls.
	 * Enter in it starts a new line. Under a grid-owned session, Tab and F2
	 * commit.
	 */
	editCell?: GridEditCell<T>
	/**
	 * Validates an edited cell value in an {@link GridProps.editable | editable}
	 * grid. Receives the pending value and its row. Return an error message to
	 * reject it, or `null` to accept it. The editor shows the message inline while
	 * editing. In a grid-owned session, a save from the editor holds back while
	 * the column refuses the value: the editor stays open, and the grid speaks
	 * the message. Save of the edit overlay or of a row form moves the focus to
	 * the field of the refused value instead. A cell that closes with a refused value, as on a leave, drops
	 * and does not go to `onCommit`, and the grid announces that it did not
	 * save.
	 */
	validate?: (value: unknown, row: T) => string | null
	/**
	 * Gives the value of a text that a paste writes into a cell of this column,
	 * in an {@link GridProps.editable | editable} grid with a cell
	 * {@link GridProps.range | range}. Receives the text of the clipboard
	 * field and the row of the cell.
	 *
	 * Without it, the grid reads the text as the kind of the cell's current
	 * value. An empty cell takes the kind of its column (see
	 * {@link GridColumn.field}). A number cell reads a number as sort reads it,
	 * in the exponent form (`1e-7`), or as a copy writes it. A yes/no cell
	 * reads `true`, `false`, `yes`, `no`, `1`, or `0`. A `Date` cell reads an ISO date: `2026-11-30` as local midnight, or a date
	 * with a time, as a copy writes it. A text cell takes the text. An empty text
	 * clears a cell that holds no text. A text that does not fit goes to
	 * {@link GridEditableOptions.onReject}, as each text for a cell that holds
	 * another object does.
	 *
	 * The value then goes through {@link GridColumn.validate}, as an edited
	 * value does. In a line that a paste adds as a new row, `row` holds the
	 * values of the line as the grid reads them without `parse`, keyed by
	 * `field`.
	 */
	parse?: (text: string, row: T) => unknown
	/**
	 * Marks this column's cells as required in an {@link GridProps.editable | editable}
	 * grid: each editor carries `aria-required`, so assistive tech announces the
	 * obligation (WCAG 1.3.1 / 3.3.2). This is the programmatic cue only: enforcing
	 * a non-empty value remains the consumer's, through {@link GridColumn.validate}.
	 * In the row of {@link GridEditableOptions.newRow}, an add also gives
	 * `validate` a required cell with no value, so `validate` can block the add.
	 * No effect on a non-editable or `readOnly` column.
	 * @defaultValue false
	 */
	required?: boolean
	/**
	 * Tooltip shown when this column's cell content is truncated (see
	 * {@link GridProps.truncate}). Receives the row and returns the tooltip
	 * content; return `null` to disable the tooltip for the column. When omitted,
	 * a truncated cell shows its own full content. No effect under
	 * `truncate={false}`.
	 */
	cellTooltip?: (row: T) => ReactNode
	/**
	 * Raw value for the sort, the filter, the aggregation, and the export. It is
	 * distinct from {@link GridColumn.cell}, which renders. A column needs `value`
	 * to be searchable.
	 */
	value?: (row: T) => unknown
	/**
	 * Marks this data column as one the rows can be grouped by from the grid's
	 * chrome: the {@link GridGroupByOptions.groupButton | group-by button} shows on its
	 * header. A click groups the rows by the column, and a second click ungroups.
	 * Gates that button only; a `groupBy` binding can still name any data column
	 * directly.
	 * @defaultValue false
	 */
	groupable?: boolean
	/**
	 * Aggregates this column on the grouped body's group-header rows and the
	 * {@link GridProps.groupTotalRow | group} / {@link GridProps.grandTotalRow | grand}
	 * total rows. A built-in name reduces the column's values: its
	 * {@link GridColumn.value} accessor, else the row field named by the column
	 * id. They are coerced to numbers, with entries that don't parse skipped.
	 * `count` counts rows, and an otherwise empty set renders blank, never a
	 * fabricated zero. A function receives the rows themselves and returns any
	 * value. The grid computes each aggregate one time for each set of rows, so a
	 * function must read only its rows.
	 * Rendered through {@link GridColumn.aggregateCell} when given, else locale number
	 * formatting.
	 */
	aggregate?: GridAggregate<T>
	/**
	 * Renders this column's aggregated value on group-header and total rows,
	 * superseding the default locale number formatting. Pair a currency column's
	 * `cell` with an `aggregateCell` reading the same formatter. Receives the
	 * {@link GridAggregateCellContext}: the aggregate and the rows behind it.
	 */
	aggregateCell?: (context: GridAggregateCellContext<T>) => ReactNode
	/**
	 * Per-row props spread onto the underlying `<td>`. Use to wire ARIA, data
	 * attributes, or handlers (e.g. `role="gridcell"` + `onMouseDown` for a
	 * composite-widget wrapper like the navigable/editable cursor). Returned
	 * `className` is merged with the column's static `className`. Under
	 * `navigable` or `editable`, a returned `onMouseDown` runs before the cursor
	 * seats, and its `preventDefault()` does not stop the seat.
	 */
	cellProps?: (row: T) => Omit<ComponentProps<'td'>, 'children'>
	className?: string
	headerClassName?: string
	/**
	 * The column's width. In a non-resizable grid this is its fixed CSS width. In a
	 * resizable grid ({@link GridProps.resizable}) a `px` value seeds the column's
	 * initial width. The column holds it, sitting out the automatic content sizing,
	 * until the header's "Auto-size all columns" or "Auto-size this column"
	 * releases it to content. "Reset column widths" restores it. A manual
	 * resize overrides the seed, and, like any manual resize, holds every column
	 * where it sits. A drag can't cross the {@link GridColumn.minWidth} floor, so a
	 * single-word header stays whole. Omit it to size to content from the first
	 * render, which includes a server render. The browser lays the columns out from
	 * their content, and gives the spare width to them in proportion to their
	 * content.
	 *
	 * A number is px, matching {@link GridColumn.minWidth} and
	 * {@link GridColumn.maxWidth}, which are numbers already. A string is a CSS
	 * width. Only a plain `px` or unitless one is read as a seed; a relative or
	 * `auto` width leaves the column on content sizing.
	 */
	width?: number | string
	/**
	 * Minimum width (px); the floor the automatic sizing and a drag-resize never go
	 * below. A pointer drag, the keyboard, and the separator's `aria-valuemin`
	 * share it. A single-word header sets its own floor (its full width, so it
	 * never truncates) when larger than this. Without it, a declared `width`
	 * below the default is the floor, so a narrow column keeps its width.
	 * @defaultValue {@link DEFAULT_MIN_COLUMN_SIZE}
	 */
	minWidth?: number
	/**
	 * Maximum width (px); the ceiling a drag-resize and the automatic sizing never
	 * exceed. Also lifts the cap the autosizer otherwise places on measured content
	 * width, so a column with wide content can opt into showing more of it. A column
	 * with a `maxWidth` takes none of the spare width. Unbounded when omitted.
	 */
	maxWidth?: number
	/**
	 * Freezes the column against a horizontal scroll, pulling it to that edge and
	 * sticking it there. `'left'` / `'right'` pick the edge; `true` is `'left'`.
	 * The names are logical: `'left'` is the inline start, and `'right'` the
	 * inline end. A right-to-left grid therefore sticks a `'left'` column to its
	 * physical right edge. A pinned column can't be reordered or hidden. It shows in the column
	 * manager's matching pinned group, left columns prepended and right appended.
	 * It marks its header with a pin button that unpins it on click. This is the column's
	 * initial pin. The user moves it at runtime through the header context menu's
	 * Pin left / Pin right / Unpin items, and the column manager's per-column pin
	 * control. Those labels and their arrows name the physical edge, so in a
	 * right-to-left grid "Pin right" pins the column to `'left'`.
	 * @see {@link GridColumn.locked} for a freeze the user can't change.
	 */
	pinned?: boolean | PinSide
	/**
	 * Freezes the column to an edge like {@link GridColumn.pinned}, but the user
	 * can't release it. There is no unpin button on its header, and no Pin / Unpin
	 * items in its context menu. The column manager shows a non-interactive edge
	 * arrow for it, rather than a pin control. `'left'` / `'right'` pick the edge; `true`
	 * is `'left'`. As for `pinned`, the edge names are logical. It still lists in the column manager's matching pinned group,
	 * left columns prepended and right appended. It is excluded from reorder and
	 * hide like a pinned column. Takes precedence over `pinned` and any runtime pin
	 * change.
	 *
	 * @remarks Use for columns that must stay frozen, such as a row's identity
	 * column or a permanent actions rail. There pinning is part of the grid's
	 * design rather than a user preference.
	 */
	locked?: boolean | PinSide
	/**
	 * When false, the column cannot be hidden from the column manager. The grid
	 * also shows it when a hidden set names it.
	 * @defaultValue true
	 */
	hideable?: boolean
}

/** A column as the {@link GridColumnManager} sees it: id, display `title`, and the pin/lock/hideable flags. @internal */
export type GridColumnManagerItem = Pick<GridColumn<unknown>, 'hideable'> & {
	id: string | number
	title: ReactNode
	/**
	 * The edge the column is currently frozen to, or `undefined` when it scrolls.
	 * `'left'` is the inline start, and `'right'` the inline end.
	 * A frozen column lists in the manager's matching group (`'left'` prepended,
	 * `'right'` appended) and can't be reordered or hidden. The per-column pin
	 * control writes the change back through {@link GridColumnManagerProps.onPinChange}.
	 */
	pinned?: PinSide
	/**
	 * The edge the column is locked to, or `undefined` when it isn't locked. A
	 * locked column is frozen like {@link GridColumnManagerItem.pinned}. The manager
	 * shows a non-interactive lock for it instead of a pin control, so the
	 * user can't release it.
	 */
	locked?: PinSide
}

/**
 * Active page coordinate: the zero-based `pageIndex` and the `pageSize`.
 */
export type GridPaginationState = {
	pageIndex: number
	pageSize: number
}

/**
 * Controlled/uncontrolled pagination binding for {@link GridProps.pagination}.
 * The grid holds the page state itself.
 *
 * @remarks Two modes, selected by {@link GridPaginationOptions.manual}. In server
 * mode (the default once `rowCount` or `pageCount` is given) the grid never
 * slices. It advertises the page controls and emits page changes through
 * `onValueChange`. The consumer fetches that page and feeds it back as `rows`.
 * In client mode the grid paginates the full `rows` array itself.
 */
export type GridPaginationOptions = {
	value?: GridPaginationState
	defaultValue?: GridPaginationState
	onValueChange?: (pagination: GridPaginationState) => void

	/**
	 * Total row count across all pages; the grid derives
	 * the page count from it. Supply in server mode so the last page is known.
	 */
	rowCount?: number

	/** Total page count; takes precedence over deriving from {@link GridPaginationOptions.rowCount}. */
	pageCount?: number

	/** Page sizes offered by the footer's size picker; omit to hide the picker entirely. */
	pageSizeOptions?: number[]

	/**
	 * Server-side (manual) pagination: the consumer supplies each page's `rows`,
	 * and a `rowCount` or `pageCount` where the total is known. With neither, the
	 * page count is unknown: the footer reads "Page N" and Next stays on. When
	 * omitted, defaults to `true` if either total is given, else `false`
	 * (client-side slicing of `rows`).
	 */
	manual?: boolean
}

/** Per-column widths in pixels, keyed by stringified column id. */
export type GridColumnSizingState = Record<string, number>

/**
 * Controlled/uncontrolled column-width binding for {@link GridProps.columnSizing}.
 * Pairs with {@link GridProps.resizable} to persist and restore drag-resized
 * widths.
 *
 * @remarks `onValueChange` reports *user* width changes: a drag, a
 * keyboard nudge, or an Auto-size action. It settles once the
 * gesture does (debounce a persist on it to "save when the resize finishes").
 * The grid's own content auto-fit does **not** fire it. The fit updates the
 * rendered widths but isn't a preference, so persisting `onValueChange` never
 * saves autosized widths, only deliberate ones. "Reset column widths" fires it
 * with `{}`: the user gave the widths back to the grid.
 *
 * A `value`/`defaultValue` seeded on mount is honored as a manual width. The
 * grid mounts with the user in control, so restored widths hold on reload
 * rather than being re-fit. The binding therefore round-trips: persist what
 * `onValueChange` reports, and feed it back as `defaultValue`.
 */
export type GridColumnSizingOptions = {
	value?: GridColumnSizingState
	defaultValue?: GridColumnSizingState
	onValueChange?: (sizing: GridColumnSizingState) => void
	/**
	 * Fires with the column id when a pointer/touch drag-resize begins. Pair with
	 * {@link GridColumnSizingOptions.onResizeEnd} to bracket the drag. A keyboard nudge
	 * has no drag lifecycle (it commits straight through
	 * {@link GridColumnSizingOptions.onValueChange}), so it fires neither.
	 */
	onResizeStart?: (columnId: string) => void
	/**
	 * Fires with the column id when a pointer/touch drag-resize ends. The settled
	 * width has already flowed through {@link GridColumnSizingOptions.onValueChange}; this
	 * only marks the drag's conclusion (e.g. to re-enable something held down over
	 * it).
	 */
	onResizeEnd?: (columnId: string) => void
}

/**
 * Controlled/uncontrolled quick-search binding for {@link GridProps.search}.
 *
 * @remarks Searches the columns that declare a {@link GridColumn.value}
 * accessor, with the case and the accents ignored: the query "cafe" finds the
 * cell "Café". In client mode, the client view of the grid filters `rows`. In
 * server mode, the consumer refetches from the emitted query and feeds back
 * `rows`. {@link GridSearchOptions.manual} gives the mode and its default.
 */
export type GridSearchOptions = {
	value?: string
	defaultValue?: string
	onValueChange?: (value: string) => void
	/**
	 * Server-side (manual) filtering: the consumer refetches from the emitted
	 * query and feeds back `rows`; the grid doesn't filter locally.
	 *
	 * @remarks Filtering mode is table-wide: one client pass applies the search
	 * and the column filters ({@link GridColumnFiltersOptions.manual}), so set both the
	 * same. If they disagree the grid runs manual for both (a dev warning fires)
	 * and the client-side surface won't filter.
	 * @defaultValue `true` with server pages, except in `'highlight'` mode, else `false`. With server
	 * pages, a filter search with no `onValueChange` and no `manual` shows no search box.
	 */
	manual?: boolean
	/**
	 * How the query acts on the rows. `'filter'` prunes: non-matching rows drop
	 * from the view (the default quick-search). `'highlight'` keeps every row
	 * instead. The matched substring is marked in each cell the search scans (the
	 * columns declaring a {@link GridColumn.value}). A match therefore reads as an
	 * emphasis rather than a prune.
	 *
	 * @remarks Highlighting decorates the rendered value, so it marks the text a
	 * cell renders. That is a plain string, or the string leaves nested inside a
	 * custom `cell` node. A non-text cell passes through unmarked. Independent of
	 * {@link GridColumnFiltersOptions}, which always prune; a highlight-mode search paired
	 * with active column filters marks matches among the rows those filters leave.
	 * Under {@link GridSearchOptions.manual} the grid never prunes anyway, so this only
	 * governs whether the returned rows are also marked.
	 * @defaultValue 'filter'
	 */
	mode?: 'filter' | 'highlight'
	/**
	 * Placeholder for the search input.
	 * @defaultValue `'Search'`, in the language of the reader.
	 */
	placeholder?: string
}

/**
 * One column's filter: its id and the query tree the column filters by.
 *
 * @remarks The value is typed rather than `unknown`. The grid's filter function
 * evaluates it as a {@link QueryGroup} and reads anything else as no filter.
 */
export type GridColumnFilterState = { id: string; value: QueryGroup }

/**
 * Controlled/uncontrolled per-column filter binding for
 * {@link GridProps.columnFilters}.
 *
 * @remarks Columns opt in with {@link GridColumn.filterable} (which needs a
 * {@link GridColumn.value} accessor). Each filterable column shows a filter
 * button in its header. The button opens a filter sheet.
 * {@link GridColumnFiltersOptions.manual} gives the mode, which
 * shares the table-wide filter mode with {@link GridSearchOptions}.
 *
 * A client filter applies only to a filterable column with a `value`. An
 * entry whose id names another column, or no column, puts no constraint on
 * the rows. So does an entry whose value is not a query.
 */
export type GridColumnFiltersOptions = {
	value?: GridColumnFilterState[]
	defaultValue?: GridColumnFilterState[]
	onValueChange?: (filters: GridColumnFilterState[]) => void
	/**
	 * Server-side (manual) filtering: the consumer refetches from the emitted
	 * filters and feeds back `rows`; the grid doesn't filter locally.
	 *
	 * @remarks Filtering mode is table-wide: one client pass applies the column
	 * filters and the search ({@link GridSearchOptions.manual}), so set both the same. If
	 * they disagree the grid runs manual for both (a dev warning fires) and the
	 * client-side surface won't filter. With no filterable column, this flag has
	 * no effect, and the search keeps its own mode.
	 * @defaultValue `true` with server pages, else `false`. With server pages and no
	 * `onValueChange` or `manual`, no column shows a filter.
	 */
	manual?: boolean
	/**
	 * How each filterable column surfaces its filter. `'header'` (default) shows the
	 * funnel button in every filterable column header. `'menu'` drops the resting
	 * funnel of a sortable column, so it takes no header width. It offers the
	 * filter from the column's right-click menu instead, which the keyboard opens
	 * from the sort button. A `sortable: false` column has no such focus stop, so
	 * it keeps its funnel. The funnel of a sortable column returns only once a
	 * filter is applied, as the edit/clear affordance.
	 * @defaultValue 'header'
	 */
	affordance?: 'header' | 'menu'
}

/**
 * One entry in a Grid context menu: an actionable {@link ContextMenuItem} (a
 * `{ label, icon, onAction }`) or a {@link ContextMenuSeparator}. The defaults
 * the grid supplies render in order through the shared context-menu renderer,
 * and so does anything a {@link GridColumnMenu} / {@link GridCellMenu} builder
 * returns. It is the same schema a chart's menu uses.
 */
export type GridMenuItem = ContextMenuEntry

/**
 * The look of a tool's button in the toolbar: the object form of
 * {@link GridToolSurfaces.toolbar}. `{ iconOnly: true, tooltip: true }` gives
 * a compact cluster of icons, each with its label on hover. The `tooltip`
 * takes each form of a {@link TooltipProp}: `true` shows the accessible name
 * of the button, which is its label also when it shows only its icon.
 */
export type GridToolbarButtonOptions = TooltipProp & {
	/**
	 * Shows the icon alone. The label stays the accessible name of the button,
	 * so assistive tech still reads it.
	 * @defaultValue false
	 */
	iconOnly?: boolean
}

/**
 * The surfaces a grid tool offers itself on: a button in the toolbar's "Table
 * tools" cluster, an item in the right-click menus, or both. Export
 * ({@link GridExportOptions}) and the column manager
 * ({@link GridColumnManagerOptions}) take the same pair, defaulted the same way.
 * The menus carry the tool, and the toolbar button is opt-in, so one idiom
 * places every tool.
 *
 * @remarks Both `false` leaves the tool no chrome of its own. The column manager
 * still answers its `open` binding, which is how a host drives the dialog from
 * its own controls. Export contributes nothing, so turn it off with
 * `exportable={false}` instead, and keep the intent legible.
 */
export type GridToolSurfaces = {
	/**
	 * Renders the tool's button in the toolbar's "Table tools" cluster. The
	 * object form renders the button too, and sets its look.
	 * @defaultValue false
	 */
	toolbar?: boolean | GridToolbarButtonOptions
	/**
	 * Offer the tool in the grid's right-click menus. Silent while the menu that
	 * would carry it is off (see {@link GridProps.contextMenu}).
	 * @defaultValue true
	 */
	contextMenu?: boolean
}

/**
 * Context for a {@link GridContextMenuOptions.column} builder: the right-clicked column
 * and the actions its default items invoke.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridColumnMenuContext<T> = {
	column: GridColumn<T>
	/** This column's active sort direction, or `undefined` when it is not the sorted column. */
	sortDirection: GridSortState['direction'] | undefined
	/** Sorts this column ascending through the grid's `sort` binding. */
	sortAscending: () => void
	/** Sorts this column descending. */
	sortDescending: () => void
	/** Clears the grid's active sort. */
	clearSort: () => void
	/**
	 * This column's frozen edge, or `undefined` when it scrolls. `'left'` is the
	 * inline start, and `'right'` the inline end.
	 */
	pinned: PinSide | undefined
	/**
	 * The edge this column is locked to, or `undefined` when it isn't locked. A
	 * locked column is frozen immutably (`pinLeft` / `pinRight` / `unpin` don't
	 * move it) and its default menu offers no pin items.
	 */
	locked: PinSide | undefined
	/** Freezes this column against the inline start, which is the left edge in a left-to-right grid. */
	pinLeft: () => void
	/** Freezes this column against the inline end, which is the right edge in a left-to-right grid. */
	pinRight: () => void
	/** Releases this column back into the scrolling area. */
	unpin: () => void
	/**
	 * Sizes every data column to its content ("Auto-size all columns"), as
	 * `autoSizeColumn` sizes each one. It is `undefined` when the grid is not
	 * resizable.
	 */
	autoSizeColumns: (() => void) | undefined
	/**
	 * Sizes this column to its content ("Auto-size this column"). It is
	 * `undefined` when the grid is not resizable, or for one of the non-data
	 * columns (selection, actions, drag handle, expander). The rest of the columns hold where they sit.
	 */
	autoSizeColumn: (() => void) | undefined
	/**
	 * Gives the widths back to the grid's automatic fit ("Reset column widths"),
	 * as on a fresh mount with no saved widths. It is `undefined` when the grid is
	 * not resizable, or when no column holds a width other than its automatic one.
	 */
	resetColumnWidths: (() => void) | undefined
	/** Opens the column-manager dialog ("Manage columns"). It does nothing when the grid has no column manager. */
	chooseColumns: () => void
	/** One action per configured export type (see {@link GridProps.exportable}); empty when export is off, or held back from the menus by its {@link GridToolSurfaces.contextMenu} switch. */
	exportActions: GridExportAction[]
}

/**
 * Header context-menu config: `true` for the default items, or a
 * builder receiving the {@link GridColumnMenuContext} and those defaults. The
 * defaults are, in order:
 *
 * - Manage columns, when the column manager is reachable.
 * - Filter, under the `'menu'` filter affordance.
 * - The Sort menu (Sort ascending / Sort descending, plus Clear sort once the
 *   column is sorted). A direction is left out only when the grid sorts by
 *   this column alone in that direction. Under a sort by more than one column,
 *   both directions stay, because each collapses the sort onto this column.
 * - The Pin menu (Pin left / Pin right / Unpin).
 * - The Move menu (key `move`), which moves the column one place or to an
 *   edge, while the columns reorder (see {@link GridProps.columnReorder}).
 * - Group by …, when groupable.
 * - The Auto-size menu (this column, all columns, then Reset column widths),
 *   when resizing is on.
 * - The Width menu (key `width`), which widens or narrows the column one
 *   step, when resizing is on.
 * - The Export menu.
 *
 * No separator divides them.
 *
 * The builder returns the final list to
 * extend, reorder, or replace them. `false` gives the headers no
 * menu.
 *
 * @remarks Each of those menus is a hover-opened submenu holding its actions;
 * one that would hold a single action renders as that action instead.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridColumnMenu<T> =
	boolean | ((context: GridColumnMenuContext<T>, defaults: GridMenuItem[]) => GridMenuItem[])

/**
 * Context for a {@link GridContextMenuOptions.cell} builder: the right-clicked row, its
 * column, that cell's value, and a `copy` action.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridCellMenuContext<T> = {
	row: T
	column: GridColumn<T>
	/** The column's {@link GridColumn.value} for the row, else its rendered text. */
	value: unknown
	/**
	 * Copies to the clipboard what Ctrl+C copies: the cell range when it holds
	 * this cell, else this cell. Each cell reads through
	 * {@link GridColumn.value}, else the row field named by the column id, and
	 * takes the formula guard of the TSV. The HTML form of the block goes with
	 * the text where the clipboard takes it.
	 */
	copy: () => void
	/** One action per configured export type (see {@link GridProps.exportable}); empty when export is off, or held back from the menus by its {@link GridToolSurfaces.contextMenu} switch. */
	exportActions: GridExportAction[]
}

/**
 * Body-cell context-menu config: `true` for the default items, or a builder
 * that receives the {@link GridCellMenuContext} and the defaults. The builder
 * returns the final item list. The defaults are Copy, then Fill down, Fill
 * up, Fill right, and Fill left when a cell {@link GridProps.range | range}
 * can fill, then Move up and Move down (keys `move-row-up` and
 * `move-row-down`) while the rows reorder (see
 * {@link GridProps.rowReorder}), then the Export menu when
 * {@link GridProps.exportable} is on. A move that does not change the order
 * is left out.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridCellMenu<T> =
	boolean | ((context: GridCellMenuContext<T>, defaults: GridMenuItem[]) => GridMenuItem[])

/**
 * Right-click context menus for {@link GridProps.contextMenu}: a `column` menu on
 * headers and a `cell` menu on body cells. Each side is on by default. Set a
 * side to `false` to drop its menu, or to a builder to reshape its items.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridContextMenuOptions<T> = {
	column?: GridColumnMenu<T>
	cell?: GridCellMenu<T>
	/**
	 * Cap the menus at their density height, scrolling past it. Off by default:
	 * the grid's built-in rows are a short, fixed set, so a cap clips the last one
	 * and reads as truncation. Turn it on for a `column` / `cell` builder that adds
	 * enough rows to run past the viewport. Applies to the column and cell menus
	 * alike, and to their submenus.
	 * @defaultValue false
	 */
	capped?: boolean
}
