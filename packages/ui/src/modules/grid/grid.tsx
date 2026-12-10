'use client'

import { memo, useMemo } from 'react'
import { useMediaQuery } from '../../hooks/use-media-query'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { resolveOption } from '../../utilities/resolve-option'
import { GridData } from './grid-data'
import type { GridDataProps } from './grid-data-types'
import type { GridPaginationOptions } from './types'

/**
 * Props for {@link Grid}: a flat `rows` source mapped through `columns`. Pass an
 * `editable` {@link GridEditableConfig} to bake in per-row inline editing.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridProps<T> = Omit<GridDataProps<T>, 'pagination' | 'contentHeight' | 'windowed'> & {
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
	 * `maxHeight="fill"` and no `infiniteScroll`. That grid shows
	 * pages of 10 rows, and stamps `data-content-height`, so a box that can grow
	 * takes the height of a page. An example is a dashboard tile in the re-pack
	 * of a narrow board: the document then has no scroll region inside a scroll
	 * region. In a box of fixed height, the 10 rows scroll. Pass `false` to keep
	 * all the rows in the scroll region of the box (see `maxHeight` for the
	 * window of a long grid).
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

/** The pages of a grid that fills its box, with `pagination` unset. */
const FILL_PAGINATION: GridPaginationOptions = { defaultValue: { pageIndex: 0, pageSize: 10 } }

/** The pagination of `pagination={true}`: client mode, at the default page size. */
const DEFAULT_PAGINATION: GridPaginationOptions = {}

/**
 * Data grid over a flat `rows` source. Maps each row through `columns`, keys rows
 * via `getKey`, and sorts its rows by column value itself. It shares that state
 * with head and cells through context. Sort, selection, and `columnOrder`
 * are controllable. Selecting rows surfaces a batch-action {@link Toolbar}, and
 * a column manager dialog reorders and hides columns. The `reorder` adds header
 * drag handles, and `navigable` adds a keyboard cell cursor (`role="grid"` with
 * an `aria-activedescendant` active cell). A row or cell click handler adds
 * the cursor too. The `range` lets that cursor hold a
 * rectangular cell range, which copies as TSV and, in an editable grid, takes a
 * paste or a fill. The `size` sets the density step of the cell padding, and
 * `condensed` steps the whole grid down a notch. That covers padding, cell font,
 * header chrome, and the compact step of the table scope, which cell content
 * follows.
 *
 * Pass `editable` (a {@link GridEditableConfig}) to bake in inline editing. A
 * row in the editable set puts all of its editable cells into edit mode at once.
 * Each editor is inferred from the value's primitive type, or comes from a
 * column's {@link GridColumn.editCell} slot. Edits stage live; removing the row from the
 * set saves its changed cells as one batch through
 * {@link GridEditableConfig.onCommit} (Escape reverts a cell). A grid-owned
 * session ({@link GridEditableConfig.session}) can narrow to one cell instead
 * through {@link GridEditableConfig.scope}.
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
 * - in a scroll region past 100 rows, windowed rows with full row/column counts.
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
function GridImpl<T>({ pagination, infiniteScroll, maxHeight, ...props }: GridProps<T>) {
	// Infinite scroll needs a scroll region, so it fills the box unless
	// `maxHeight` gives a cap.
	const cap = maxHeight ?? (infiniteScroll ? 'fill' : undefined)

	// A grid that fills its box shows pages, so a box that can grow holds them.
	// Infinite scroll replaces the pages.
	const pages = pagination === undefined && cap === 'fill' && !infiniteScroll

	const resolved = useMemo(
		() => resolveOption(pagination, DEFAULT_PAGINATION) ?? undefined,
		[pagination],
	)

	const printing = useMediaQuery('print')

	// A long grid in a scroll region renders only the rows in view, and so does
	// a grid that loads more rows. A page is short, so it renders whole. A row
	// drag passes each row, so a grid with row reorder renders them all, and so
	// does a print.
	const windowed =
		cap !== undefined &&
		!pages &&
		resolved === undefined &&
		props.rowReorder === undefined &&
		!printing &&
		(infiniteScroll !== undefined || props.rows.length > WINDOW_ABOVE)

	return (
		<GridData<T>
			{...props}
			infiniteScroll={infiniteScroll}
			windowed={windowed}
			maxHeight={cap}
			pagination={pages ? FILL_PAGINATION : resolved}
			contentHeight={pages}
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
