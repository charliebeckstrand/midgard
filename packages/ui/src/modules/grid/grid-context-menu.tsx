'use client'

import type { MouseEvent, ReactNode, RefObject } from 'react'
import { useCallback, useMemo, useRef, useState } from 'react'
import { ContextMenuList } from '../../components/context-menu'
import { Menu, MenuContent } from '../../components/menu'
import { useMenuActions } from '../../components/menu/context'
import { announce } from '../../core/announcer'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useTimeout } from '../../hooks/use-timeout'
import { focusDropped } from '../../primitives/focus/focus-dropped'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { copyRichText } from '../../utilities/export-output'
import { isNativeContextMenuRequest } from '../../utilities/native-context-menu'
import { describeResize } from './engine/grid-announcements'
import { isDataColumn } from './engine/grid-column/data'
import { columnLabel } from './engine/grid-column/label'
import { COLUMN_RESIZE_PAGE_STEP, GRID_STATUS_DEBOUNCE_MS } from './engine/grid-constants'
import type { GridMenuResolution } from './engine/grid-menu-targeting'
import {
	openKeyboardMenu,
	resolveTarget,
	tryCellMenu,
	tryColumnGroupMenu,
	tryGroupMenu,
} from './engine/grid-menu-targeting'
import { gridMessages } from './engine/grid-messages'
import { frozenSide, normalizeFreeze } from './engine/grid-pin/overrides'
import type { GridRangeFill } from './engine/grid-range/fill'
import type { GridItemMoves } from './engine/grid-reorder-move'
import { columnSort } from './engine/grid-sort/state'
import type { GridColumnFilter } from './engine/grid-table/filter-view'
import type { GridColumnResize } from './engine/grid-table/resize-view'
import type { ColumnMenuArgs, ColumnMenuMove, ColumnMenuWidth } from './grid-context-menu-utilities'
import {
	COLUMN_MOVES,
	ROW_MOVES,
	cellMenuItems,
	columnMenuItems,
	fillItems,
	rowMoveItems,
} from './grid-context-menu-utilities'
import type {
	GridCellMenuContext,
	GridColumn,
	GridColumnMenuContext,
	GridContextMenuOptions,
	GridMenuItem,
} from './types'
import type { GridCopyAt } from './use-grid-cursor-nav'

/** Props for {@link GridContextMenu}. @internal */
export type GridContextMenuProps<T> = Pick<
	ColumnMenuArgs<T>,
	| 'sort'
	| 'sortColumn'
	| 'clearSort'
	| 'pinColumn'
	| 'groupBy'
	| 'autoSizeColumns'
	| 'autoSizeColumn'
	| 'resetColumnWidths'
	| 'chooseColumns'
	| 'manageLabel'
	| 'exportActions'
> & {
	config: GridContextMenuOptions<T>
	/**
	 * Opens the column manager from a menu builder, or `null` when the grid has no
	 * manager. `chooseColumns` is `null` also when only the menu item is off.
	 */
	openColumnManager: (() => void) | null
	/**
	 * Whether right-clicks resolve to a menu at all. When `false` every click
	 * falls through to the native menu: the stand-down for a grid with no data.
	 * A *flag* rather than unmounting this wrapper. The wrapper appearing later
	 * (data arriving) would remount the whole table region, tearing down the
	 * scroll container out from under the virtualizer mid-commit.
	 * @defaultValue true
	 */
	enabled?: boolean
	/** Visible columns, for resolving a right-clicked header/cell to its column. */
	columns: GridColumn<T>[]
	/** Rendered rows, parallel to `rowKeys`, for resolving a cell to its row. */
	rows: readonly T[]
	rowKeys: (string | number)[]
	/** The fill of the cell range, for the cell menu's Fill items, or `undefined` while the grid cannot fill. */
	fill: GridRangeFill | undefined
	/** The copy of the cell menu's Copy item: the range that holds the cell, else the cell. */
	copyAt: GridCopyAt
	/**
	 * Resolves the group-header menu items and name for a right-clicked group by
	 * its key (the group's text key) and its header row, or `null` when the row
	 * manager / grouping isn't live. Backs the "Manage rows" menu on the group-header row.
	 */
	rowGroupMenu: ((key: string, header: HTMLElement) => GridMenuResolution | null) | null
	/**
	 * Resolves the column-group band menu items and name for a right-clicked
	 * group by its id (`data-group-id`), or `null` when grouping is off. Backs the badge menu's
	 * Clear color / Manage columns items.
	 */
	columnGroupMenu: ((id: string) => GridMenuResolution | null) | null
	/**
	 * The grid's column-filter model, or `null` when it has none. Backs the column
	 * menu's "Filter …" item under the `'menu'` filter affordance.
	 */
	columnFilter: GridColumnFilter | null
	/**
	 * The menu moves of the columns, or `null` while the header does not
	 * reorder. Backs the column menu's Move items.
	 */
	columnMoves: GridItemMoves | null
	/**
	 * The menu moves of the rows. Backs the cell menu's "Move up" and "Move
	 * down" items. They offer no move while the rows do not reorder.
	 */
	rowMoves: GridItemMoves
	/**
	 * The column-resize controls, or `null` when the grid is not resizable.
	 * Backs the column menu's Width items.
	 */
	resize: GridColumnResize | null
	children: ReactNode
}

/**
 * Right-click context menus for a {@link Grid}: a single cursor-anchored
 * {@link Menu} wrapping the table region. A right-click on a header (`th`) or
 * data cell (`td`) is resolved to its column and row through the
 * `data-grid-col` / `data-grid-row` attributes. Its items then render: the grid
 * defaults, optionally reshaped by a `column` / `cell` builder. A click
 * that lands on neither leaves the native menu alone.
 *
 * @typeParam T - Shape of a single row.
 * @internal
 */
export function GridContextMenu<T>({
	config,
	enabled = true,
	columns,
	rows,
	rowKeys,
	sort,
	sortColumn,
	clearSort,
	pinColumn,
	groupBy,
	autoSizeColumns,
	autoSizeColumn,
	resetColumnWidths,
	chooseColumns,
	openColumnManager,
	manageLabel,
	exportActions,
	fill,
	copyAt,
	rowGroupMenu,
	columnGroupMenu,
	columnFilter,
	columnMoves,
	rowMoves,
	resize,
	children,
}: GridContextMenuProps<T>) {
	// The builders, read apart from the config: a call through `config` would make
	// the whole config a dependency of each resolver.
	const { column: columnMenu, cell: cellMenu, capped } = config

	const intl = useIntl()

	const [items, setItems] = useState<GridMenuItem[]>([])

	// The name of the open menu, from its target. A context menu has no trigger
	// to name it.
	const [name, setName] = useState<string>()

	// Bumped on every open so the rendered list remounts. Right-clicking a second
	// header while the menu is still open swaps the items under it, and a submenu
	// the previous column left open (same entry key, same component instance)
	// would otherwise carry over, showing one column's rows under another's menu.
	const [generation, setGeneration] = useState(0)

	const commitItems = useCallback((next: GridMenuResolution) => {
		setItems(next.items)

		setName(next.name)

		setGeneration((prev) => prev + 1)
	}, [])

	// The element of the grid that held the focus as the menu opened. It takes
	// the focus back when the menu closes.
	const returnFocus = useRef<HTMLElement | null>(null)

	const columnById = useMemo(
		() => new Map(columns.map((column) => [String(column.id), column])),
		[columns],
	)

	// A width step lands in a later commit than the click, so the timer calls a
	// stable event, which reads the width of the newest commit. The announcement
	// is the one that the resize handle speaks after a key (WCAG 4.1.3).
	const announceWidth = useStableEvent((id: string | number, label: string) => {
		if (resize) announce(describeResize(intl, label, resize.getSize(id)))
	})

	const announceTimer = useTimeout()

	const columnWidth = useCallback(
		(column: GridColumn<T>): ColumnMenuWidth | null => {
			if (!resize?.canResize(column.id)) return null

			const size = resize.getSize(column.id)

			const { min, max } = resize.bounds(column.id)

			const { nudge } = resize.actions

			return {
				canIncrease: size < max,
				canDecrease: size > min,
				step: (direction) => {
					nudge(column.id, direction * COLUMN_RESIZE_PAGE_STEP)

					announceTimer.set(
						() => announceWidth(column.id, columnLabel(column)),
						GRID_STATUS_DEBOUNCE_MS,
					)
				},
			}
		},
		[resize, announceTimer, announceWidth],
	)

	const columnMove = useCallback(
		(column: GridColumn<T>): ColumnMenuMove | null => {
			if (!columnMoves) return null

			const id = String(column.id)

			const targets = columnMoves.targets(id, COLUMN_MOVES)

			if (targets.length === 0) return null

			return { targets, run: (target) => columnMoves.move(id, target) }
		},
		[columnMoves],
	)

	const resolveColumnItems = useCallback(
		(columnId: string, rtl: boolean): GridMenuResolution | null => {
			if (!columnMenu) return null

			const column = columnById.get(columnId)

			if (!column) return null

			const sortDirection = columnSort(sort, column.id).direction

			const filter = columnFilter
				? {
						canFilter: columnFilter.canFilter(column.id),
						affordance: columnFilter.affordance,
						openFilter: () => columnFilter.requestOpen(column.id),
					}
				: null

			const defaults = columnMenuItems({
				intl,
				column,
				sort,
				sortDirection,
				sortColumn,
				clearSort,
				pinColumn,
				groupBy,
				autoSizeColumns,
				autoSizeColumn,
				resetColumnWidths,
				chooseColumns,
				manageLabel,
				exportActions,
				filter,
				move: columnMove(column),
				width: columnWidth(column),
				rtl,
			})

			const name = intl.formatMessage(gridMessages.columnMenu, { column: columnLabel(column) })

			// A boolean `column` opt-in takes the defaults untouched; only a builder
			// function needs the context, so it's built solely on that path.
			if (typeof columnMenu !== 'function') return { items: defaults, name }

			const context: GridColumnMenuContext<T> = {
				column,
				sortDirection,
				sortAscending: () => sortColumn(column.id, 'asc'),
				sortDescending: () => sortColumn(column.id, 'desc'),
				clearSort,
				pinned: frozenSide(column),
				locked: normalizeFreeze(column.locked),
				pinLeft: () => pinColumn(column.id, 'left'),
				pinRight: () => pinColumn(column.id, 'right'),
				unpin: () => pinColumn(column.id, false),
				autoSizeColumns: autoSizeColumns ?? undefined,
				autoSizeColumn:
					autoSizeColumn && isDataColumn(column) ? () => autoSizeColumn(column.id) : undefined,
				resetColumnWidths: resetColumnWidths ?? undefined,
				chooseColumns: () => openColumnManager?.(),
				exportActions,
			}

			return { items: columnMenu(context, defaults), name }
		},
		[
			columnMenu,
			columnById,
			sort,
			sortColumn,
			clearSort,
			pinColumn,
			groupBy,
			autoSizeColumns,
			autoSizeColumn,
			resetColumnWidths,
			chooseColumns,
			openColumnManager,
			manageLabel,
			exportActions,
			columnFilter,
			columnMove,
			columnWidth,
			intl,
		],
	)

	const resolveCellItems = useCallback(
		(columnId: string, rowKey: string, text: string, rtl: boolean): GridMenuResolution | null => {
			if (!cellMenu) return null

			const column = columnById.get(columnId)

			// Found at the right-click, not kept in a map: a sort, a filter, or a
			// save changes the rows far more often than a cell menu opens.
			const row = rows[rowKeys.findIndex((key) => String(key) === rowKey)]

			if (!column || row === undefined) return null

			const value = column.value ? column.value(row) : text

			// The same copy as Ctrl+C on the cell or on the range that holds it. Read
			// as the menu opens, as the fill items are: the menu takes focus from the
			// grid, and the grid then ends its cursor.
			const block = copyAt(rowKey, columnId)

			const copy = () => {
				if (block) copyRichText(block.text, block.html)
			}

			const moves = rowMoveItems(intl, rowMoves.targets(rowKey, ROW_MOVES), (target) =>
				rowMoves.move(rowKey, target),
			)

			const defaults = cellMenuItems(intl, copy, exportActions, fillItems(intl, fill, rtl), moves)

			const name = intl.formatMessage(gridMessages.cellMenu)

			// As with columns: the context is built only for a builder function, not
			// the boolean opt-in that takes the defaults as-is.
			if (typeof cellMenu !== 'function') return { items: defaults, name }

			const context: GridCellMenuContext<T> = {
				row,
				column,
				value,
				copy,
				exportActions,
			}

			return { items: cellMenu(context, defaults), name }
		},
		[cellMenu, columnById, rows, rowKeys, exportActions, fill, copyAt, rowMoves, intl],
	)

	// `enabled` gates every resolver (a `null` resolution leaves the native menu
	// alone), so a no-data grid stands its menus down without unmounting this
	// wrapper (see the prop's remark).
	// The pin items and the fill items name the physical edge, so the items read
	// the direction of the cell the menu opens on. The menu itself portals out of
	// the grid.
	const resolveItems = useCallback(
		(target: HTMLElement): GridMenuResolution | null => {
			if (!enabled) return null

			const rtl = isRtl(target)

			return resolveTarget(
				target,
				(id) => resolveColumnItems(id, rtl),
				(id, rowKey, text) => resolveCellItems(id, rowKey, text, rtl),
			)
		},
		[enabled, resolveColumnItems, resolveCellItems],
	)

	// Group-header rows carry their own menu (Manage rows, expand/collapse, color),
	// keyed by the group's text key; `null` when the row manager isn't live.
	const resolveGroupItems = useCallback(
		(key: string, header: HTMLElement): GridMenuResolution | null =>
			enabled && rowGroupMenu ? rowGroupMenu(key, header) : null,
		[enabled, rowGroupMenu],
	)

	// Column-group band badges carry their own menu (Clear color, Manage columns),
	// keyed by the group's id; `null` when grouping is off.
	const resolveColumnGroupItems = useCallback(
		(id: string): GridMenuResolution | null =>
			enabled && columnGroupMenu ? columnGroupMenu(id) : null,
		[enabled, columnGroupMenu],
	)

	// Restore focus to the grid when the menu closes, so the cursor (kept seated
	// by the grid's blur guard) picks up where it left off. The menu gives back
	// only the focus that it holds, or that its close dropped. Focus that an item
	// moved to another element stays there. A press outside the menu closes it
	// before the browser moves the focus, so the pressed control still takes the focus.
	const handleOpenChange = useCallback((next: boolean) => {
		if (next) return

		const target = returnFocus.current

		returnFocus.current = null

		if (focusDropped() || document.activeElement?.closest('[role="menu"]')) {
			focusFromInput(target, { preventScroll: true })
		}
	}, [])

	return (
		<Menu onOpenChange={handleOpenChange} capped={capped}>
			<GridContextMenuSurface
				resolveItems={resolveItems}
				resolveGroupItems={resolveGroupItems}
				resolveColumnGroupItems={resolveColumnGroupItems}
				setItems={commitItems}
				returnFocus={returnFocus}
			>
				{children}
			</GridContextMenuSurface>

			<MenuContent aria-label={name}>
				<ContextMenuList key={generation} items={items} />
			</MenuContent>
		</Menu>
	)
}

/**
 * The right-click / keyboard delegation surface, rendered inside {@link Menu} so it
 * can open the menu through the menu's {@link useMenuActions} `openAt`. A
 * `contents` wrapper keeps it out of layout. A right-click resolves the cell or
 * header under the pointer and opens the menu there. The keyboard context-menu
 * (Shift+F10 / the ContextMenu key) fires on the focused grid rather than a
 * cell. It is retargeted to the active cursor cell (WCAG 2.1.1). Each open records
 * the element of the grid that holds the focus, to restore the focus to on close.
 * Stops propagation either way so the menu opens once.
 *
 * @internal
 */
function GridContextMenuSurface({
	resolveItems,
	resolveGroupItems,
	resolveColumnGroupItems,
	setItems,
	returnFocus,
	children,
}: {
	resolveItems: (target: HTMLElement) => GridMenuResolution | null
	resolveGroupItems: (key: string, header: HTMLElement) => GridMenuResolution | null
	resolveColumnGroupItems: (id: string) => GridMenuResolution | null
	setItems: (menu: GridMenuResolution) => void
	returnFocus: RefObject<HTMLElement | null>
	children: ReactNode
}) {
	const { openAt } = useMenuActions()

	const handleContextMenu = useCallback(
		(event: MouseEvent<HTMLDivElement>) => {
			// The grid drives the menu through `openAt`; the Menu wrapper must not also
			// fire for the same event.
			event.stopPropagation()

			// Ctrl + secondary-button click yields to the browser's native menu; a
			// Ctrl + primary-button click (macOS's secondary click) falls through to
			// the grid menu instead, so Mac users reach it without a right button
			// (CONT-04). Shared with the {@link Menu} context menu.
			if (isNativeContextMenuRequest(event)) return

			const target = event.target as HTMLElement

			// A right-click in a detail panel of this grid belongs to the content of
			// the panel. A grid nested there has its own headers and cells, and their
			// column ids and row keys name nothing in this grid. Such a grid with a
			// menu of its own stops the event before it gets here.
			const panel = target.closest('[data-detail-row]')

			if (panel && event.currentTarget.contains(panel)) return

			// Opens the menu at a point with the resolved items, suppressing the native
			// menu; an empty/absent set leaves the browser's own menu alone.
			const commit = (
				menu: GridMenuResolution | null,
				anchor: HTMLElement,
				x: number,
				y: number,
			) => {
				if (!menu || menu.items.length === 0) return

				event.preventDefault()

				// The menu takes the focus as it opens, so the holder is read here.
				const focused = document.activeElement

				if (focused instanceof HTMLElement && event.currentTarget.contains(focused)) {
					returnFocus.current = focused
				}

				setItems(menu)

				openAt(anchor, x, y)
			}

			// Group-header row, then column-group band, then data cell, then (no cell)
			// the keyboard menu on the focused grid; each consumes the event on
			// a match.
			if (tryGroupMenu(target, event, resolveGroupItems, commit)) return

			if (tryColumnGroupMenu(target, event, resolveColumnGroupItems, commit)) return

			if (tryCellMenu(target, event, resolveItems, commit)) return

			openKeyboardMenu(target, resolveItems, resolveGroupItems, commit, returnFocus)
		},
		[openAt, resolveItems, resolveGroupItems, resolveColumnGroupItems, setItems, returnFocus],
	)

	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: a right-click delegation surface, not an interactive control; the floating menu carries the keyboard model
		<div className="contents" onContextMenu={handleContextMenu}>
			{children}
		</div>
	)
}
