'use client'

import { memo, useMemo } from 'react'
import { useMediaQuery } from '../../hooks/use-media-query'
import { useStableValue } from '../../hooks/use-stable-value'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { resolveOption } from '../../utilities/resolve-option'
import { sameElements } from '../../utilities/same-elements'
import {
	limitColumns,
	resolveColumnLimits,
	resolveHeldRows,
	resolveTransforms,
} from './engine/grid-data/partial-set'
import { GridData } from './grid-data'
import type { GridDataProps } from './grid-data-types'
import type { GridPaginationOptions } from './types'

/**
 * Props for {@link Grid}: a flat `rows` source mapped through `columns`. Pass an
 * `editable` {@link GridEditableOptions} to bake in per-row inline editing.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridProps<T> = Omit<GridDataProps<T>, 'pagination' | 'windowed'> & {
	/**
	 * Pagination. `true` gives pages of 10 rows in client mode. A
	 * {@link GridPaginationOptions} binding also controls the page, the
	 * totals, and the page sizes. In server mode (the default once
	 * `rowCount`/`pageCount` is supplied) the consumer
	 * feeds each page as `rows`; in client mode the grid slices `rows` itself.
	 * Renders a footer with a row-range status, page navigation, and an optional
	 * page-size picker. The footer is one row. Its own width sets the layout:
	 * below 672px the numbered pages hide, and Previous/Next carry the
	 * navigation.
	 *
	 * Omit it to render every row with no footer. The exception is a grid with
	 * `maxHeight="fill"`, no `infiniteScroll`, and no `rowReorder`. That grid
	 * shows pages of 10 rows. Pass `false` to keep all the rows in the scroll
	 * region of the box (see `maxHeight` for the window of a long grid).
	 *
	 * A grid with `maxHeight="fill"` that shows pages, and no window of rows,
	 * stamps `data-content-height`, so a box that can grow takes the height of a
	 * page. An example is a dashboard tile in the re-pack of a narrow board: the
	 * document then has no scroll region inside a scroll region. In a box of fixed
	 * height, the rows of a page scroll. Client grouping shows every group with no
	 * pages, so a grouped grid keeps the height of its box.
	 *
	 * The page navigation is a `<nav>` landmark. Its name comes from the name that
	 * `tableProps` gives the grid: an `aria-label` of `Orders` gives
	 * `Orders pagination`, and an `aria-labelledby` gives the same label followed
	 * by "pagination". A grid with no name gives the name `Pagination`. Give each
	 * grid on a page its own name, so that each nav also has its own name.
	 *
	 * @see {@link GridPaginationOptions}
	 * @defaultValue no pages, except under `maxHeight="fill"` (see above)
	 */
	pagination?: boolean | GridPaginationOptions
}

/** The pagination of `pagination={true}`: client mode, at the default page size. */
const DEFAULT_PAGINATION: GridPaginationOptions = {}

/**
 * Data grid over a flat `rows` source. Maps each row through `columns`, keys rows
 * via `getKey`, and sorts its rows by column value itself when it holds each row. It shares that state
 * with head and cells through context. Sort, selection, and `columnOrder`
 * are controllable. Selecting rows surfaces a batch-action {@link Toolbar}, and
 * a column manager dialog reorders and hides columns. The `columnReorder` adds header
 * drag handles, and `navigable` adds a keyboard cell cursor (`role="grid"` with
 * an `aria-activedescendant` active cell). A row or cell click handler adds
 * the cursor too. The `range` lets that cursor hold a
 * rectangular cell range, which copies as TSV and, in an editable grid, takes a
 * paste or a fill. The `size` sets the density step of the cell padding, and
 * `condensed` steps the whole grid down a notch. That covers padding, cell font,
 * header chrome, and the compact step of the table scope, which cell content
 * follows.
 *
 * Pass `editable` (a {@link GridEditableOptions}) to bake in inline editing. A
 * row in the editable set puts all of its editable cells into edit mode at once.
 * Each editor is inferred from the value's primitive type, or comes from a
 * column's {@link GridColumn.editCell} slot. Edits stage live; removing the row from the
 * set saves its changed cells as one batch through
 * {@link GridEditableOptions.onCommit} (Escape reverts a cell). A grid-owned
 * session ({@link GridEditableOptions.session}) can narrow to one cell instead
 * through {@link GridEditableOptions.scope}.
 *
 * The editing layer (the editors, the new-row slot, and the row form) is in a
 * chunk of its own, and only an editable grid loads it. On the server and in
 * hydration, an editable grid waits for the chunk, so the server markup stays.
 * An editable grid that mounts on the client before the chunk is loaded renders
 * read-only until the chunk is there. A change of `editable` from set to unset,
 * or back, mounts the grid again.
 *
 * Renders:
 *
 * - a loading skeleton (`aria-busy` with a polite status);
 * - an `empty` slot when there are no rows;
 * - a header row, which sticks to the top under `header={{ position: 'sticky' }}`;
 * - an optional `footer` summary bar: row total, selected count, custom content;
 * - under `maxHeight` past 100 rows, windowed rows with full row/column counts.
 *
 * @remarks Client component.
 *
 * Memoized on its (shallow-equal) props. A parent that re-renders while holding
 * the grid's `columns`, `rows`, `getKey`, and config identities steady skips
 * re-rendering it. A chat transcript re-rendering on every streamed token around
 * a settled inline grid is the example. A prop whose identity churns each render
 * defeats the memo. Derive those once at the call site, and memoize the parsed
 * columns and rows. An embedded grid then rests when its data is unchanged.
 * @typeParam T - Shape of a single row.
 */
function GridImpl<T>({
	pagination,
	infiniteScroll,
	maxHeight,
	columns,
	sort,
	search,
	columnFilters,
	...props
}: GridProps<T>) {
	// Infinite scroll needs a scroll region, so it fills the box unless
	// `maxHeight` gives a cap.
	const cap = maxHeight ?? (infiniteScroll ? 'fill' : undefined)

	// A grid that fills its box shows pages by default, so a box that can grow
	// holds them. Infinite scroll replaces the pages. A row drag passes each row,
	// and pages turn it off, so a grid with row reorder keeps all its rows.
	const fillPages = cap === 'fill' && infiniteScroll === undefined && props.rowReorder === undefined

	const resolved = useMemo(
		() => resolveOption(pagination ?? fillPages, DEFAULT_PAGINATION) ?? undefined,
		[pagination, fillPages],
	)

	const held = resolveHeldRows(resolved, infiniteScroll)

	const transforms = useMemo(
		() => resolveTransforms(held, { sort, search, columnFilters }),
		[held, sort, search, columnFilters],
	)

	const { unsortable, unfilterable } = resolveColumnLimits(held, { sort, columnFilters })

	// A fresh array of the same columns holds the previous reference, as a
	// consumer that builds the array in render passes it. Each column phase then
	// keeps its output, and the rows and cells hold their memo.
	const heldColumns = useStableValue(columns, sameElements)

	const limitedColumns = useMemo(
		() => limitColumns(heldColumns, { unsortable, unfilterable }),
		[heldColumns, unsortable, unfilterable],
	)

	const printing = useMediaQuery('print')

	// A row drag passes each row, so a grid with row reorder is never long.
	const long = props.rowReorder === undefined && props.rows.length > WINDOW_ABOVE

	// A long grid with a cap renders only the rows in view, and so does
	// a grid that loads more rows. A print renders each row. A page renders
	// whole (see `resolveGroupingGates`).
	const windowed = cap !== undefined && !printing && (infiniteScroll !== undefined || long)

	return (
		<GridData<T>
			{...props}
			{...transforms}
			columns={limitedColumns}
			infiniteScroll={infiniteScroll}
			windowed={windowed}
			maxHeight={cap}
			pagination={resolved}
		/>
	)
}

/**
 * A data grid with sorting, filtering, grouping, selection, and virtualization.
 * It takes its columns and its rows as {@link GridProps}. Memoized on its
 * shallow-equal props, so an embedded grid rests while its host re-renders
 * around it.
 *
 * @remarks The root stamps `data-empty` while the body shows its `empty` slot
 * or its error slot in place of data rows. A container with a fixed height can
 * then let an empty grid take only its own height. The new-row slot of an
 * editable grid can show next to the message. A loading grid shows skeleton
 * rows, so it does not stamp the attribute.
 */
export const Grid = memo(GridImpl) as typeof GridImpl
