'use client'

import { useMemo, useRef } from 'react'
import type { GridBodySource, GridRowMotion } from './engine/grid-items/items'
import {
	NO_MOTIONS,
	detailItemKey,
	flatItemList,
	gridBodyItems,
	groupItemKey,
	groupRowKeys,
	itemList,
	manualRowKeys,
	rowItemKey,
} from './engine/grid-items/items'
import { ariaRowIndex } from './engine/grid-row/shell'
import { GridInfiniteScrollTrailer } from './grid-infinite-scroll-trailer'
import type { GridItemsRender } from './grid-items-body'
import { renderBodyItem } from './grid-items-body'
import { GridWindowBody } from './grid-window-body'
import { useGridCursorOrder } from './use-grid-cursor-order'
import { useGridInfiniteScroll } from './use-grid-infinite-scroll'
import type { GridRowWindow, GridWindowView } from './use-grid-item-window'
import { NO_WINDOW_RECORD, useGridItemWindow } from './use-grid-item-window'
import type { GridMotionChange, GridMotionFlips, GridMotionSource } from './use-grid-window-motion'
import { useGridWindowMotion } from './use-grid-window-motion'

/**
 * One part of a body that opens and closes: a client group, a server group, or
 * a detail panel. `anchor` is the item key of the row that heads it, and
 * `rows` gives the open keys of the rows that it shows while it is open.
 *
 * @internal
 */
type GridToggleUnit = { anchor: string; rows: () => string[] }

/**
 * A snapshot of what is open in a source: the id and the open state of each
 * client group, or the expanded key set of a master-detail or a server body. A
 * flat body opens nothing. @internal
 */
type OpenSnapshot = { ids: string[]; open: boolean[] } | ReadonlySet<string | number> | null

/** The expanded key set of a master-detail or a server source, or `null`. @internal */
function expandedSet<T>(source: GridBodySource<T>): ReadonlySet<string | number> | null {
	if (source.kind === 'detail') return source.expansion.expanded

	return source.kind === 'manual' ? source.expanded : null
}

/** The {@link OpenSnapshot} of a source. @internal */
function captureOpen<T>(source: GridBodySource<T>): OpenSnapshot {
	if (source.kind !== 'grouped') return expandedSet(source)

	return {
		ids: source.groups.map((group) => group.id),
		open: source.groups.map((group) => group.expanded),
	}
}

/** Whether a source still opens what a snapshot holds, with no allocation. @internal */
function sameOpen<T>(captured: OpenSnapshot, source: GridBodySource<T>): boolean {
	if (source.kind !== 'grouped') return captured === expandedSet(source)

	if (!captured || !('ids' in captured) || captured.ids.length !== source.groups.length) {
		return false
	}

	return source.groups.every(
		(group, index) => captured.ids[index] === group.id && captured.open[index] === group.expanded,
	)
}

/** The toggle unit of the master-detail row or the server group with this key. @internal */
function keyedUnit<T>(source: GridBodySource<T>, key: string | number): GridToggleUnit | null {
	if (source.kind === 'detail') {
		return { anchor: rowItemKey(key), rows: () => [detailItemKey(key)] }
	}

	if (source.kind !== 'manual') return null

	const segment = source.segments.find((each) => each.info?.key === key)

	if (!segment?.header) return null

	return { anchor: groupItemKey(segment.header.id), rows: () => manualRowKeys(segment) }
}

/** The units that open and close between a snapshot and a source. @internal */
function findFlips<T>(
	prev: OpenSnapshot,
	source: GridBodySource<T>,
): GridMotionFlips<GridToggleUnit> {
	if (source.kind === 'grouped') return groupFlips(prev, source)

	const flips: GridMotionFlips<GridToggleUnit> = { opened: [], closed: [] }

	const expanded = expandedSet(source)

	if (!expanded || !prev || 'ids' in prev) return flips

	// A closed unit reads the rows of the source that it closes in, which still
	// holds them.
	for (const key of prev) {
		const unit = expanded.has(key) ? null : keyedUnit(source, key)

		if (unit) flips.closed.push(unit)
	}

	for (const key of expanded) {
		const unit = prev.has(key) ? null : keyedUnit(source, key)

		if (unit) flips.opened.push(unit)
	}

	return flips
}

/** The client groups that open and close between a snapshot and a source. @internal */
function groupFlips<T>(
	prev: OpenSnapshot,
	source: Extract<GridBodySource<T>, { kind: 'grouped' }>,
): GridMotionFlips<GridToggleUnit> {
	const flips: GridMotionFlips<GridToggleUnit> = { opened: [], closed: [] }

	if (!prev || !('ids' in prev)) return flips

	const was = new Map(prev.ids.map((id, index) => [id, prev.open[index]]))

	for (const group of source.groups) {
		const before = was.get(group.id)

		if (before === undefined || before === group.expanded) continue

		const unit = {
			anchor: groupItemKey(group.id),
			rows: () => groupRowKeys(group, source.totaled),
		}

		if (group.expanded) flips.opened.push(unit)
		else flips.closed.push(unit)
	}

	return flips
}

/**
 * The one toggle mapping of each windowed body, for
 * {@link useGridWindowMotion}.
 *
 * - A close keeps each row of the unit in view as a closing row, with its
 *   height. Every other row leaves at once, and the start anchor holds the rows
 *   in view still.
 * - An open makes the first rows that fit in one viewport enter, unless the
 *   row that heads the unit ends above the view. Those rows are above the
 *   view, so they do not animate: each frame of their reveal would move the
 *   rows in view.
 * - Reduced motion keeps no closing row and makes no row enter.
 *
 * @internal
 */
function bodyMotionSource<T>(
	rowHeight: number,
): GridMotionSource<GridBodySource<T>, OpenSnapshot, GridToggleUnit, string> {
	return {
		capture: captureOpen,
		same: sameOpen,
		flips: findFlips,
		resolve: (flips, view) => {
			const change: GridMotionChange<string> = { opened: [], closing: [], entering: [] }

			for (const unit of flips.opened) openUnit(unit, change, view, rowHeight)

			if (!view) return change

			for (const unit of flips.closed) {
				for (const key of unit.rows()) {
					const size = view.size(key)

					if (size !== undefined && view.edge(key) === 'in') change.closing.push([key, size])
				}
			}

			return change
		},
	}
}

/** Adds the open of one unit to `change` (see {@link bodyMotionSource}). @internal */
function openUnit(
	unit: GridToggleUnit,
	change: GridMotionChange<string>,
	view: GridWindowView | null,
	rowHeight: number,
): void {
	const keys = unit.rows()

	change.opened.push(...keys)

	if (!view || view.edge(unit.anchor) === 'above') return

	// The rows that fit in one viewport. Only these animate open.
	const bound = Math.ceil(view.viewport / Math.max(rowHeight, 1))

	change.entering.push(...keys.slice(0, bound))
}

/** Whether a row of `motions` closes. @internal */
function hasClosing(motions: ReadonlyMap<string, GridRowMotion>): boolean {
	for (const motion of motions.values()) if (motion.phase === 'closing') return true

	return false
}

/** Props for {@link GridItemsWindow}. @internal */
type GridItemsWindowProps<T> = Omit<GridItemsRender<T>, 'motions'> & {
	/** What the body shows. */
	source: GridBodySource<T>
	rowWindow: GridRowWindow
}

/**
 * The Grid body over a window. It renders only the items of its source in view
 * plus overscan (see `gridBodyItems`), and gives their order to the cursor. A
 * flat body assumes one row height. Every other body measures each row, because
 * a group header, a leaf, a total, and a detail panel do not share one height.
 *
 * @remarks A closed group or panel gives no items. A close keeps the rows of
 * the group or panel in view as items until their reveal lands. Each takes a
 * virtual key of its own meanwhile, so the open height stays cached. The React
 * key stays the open key, so each row keeps its node and its transition. An
 * open makes only the rows that fit in one viewport mount closed and open over
 * the transition. The other rows mount open. The rows render from the source
 * that the motion applies, which trails a toggle by one commit before the
 * paint (see `useGridWindowMotion`).
 *
 * Each exposed row carries `aria-rowindex` from its position. A closing row is
 * hidden from assistive tech, and it carries no index. In a treegrid, each
 * header and each leaf also gives its place in its set from the full model
 * (see `treeRowProps`), because the window renders only some rows of the set.
 *
 * The row of the cursor and the row that holds focus stay mounted out of view,
 * at their true positions and with their `aria-rowindex` (see
 * `useGridWindowKeep`). A flat body fires the infinite-scroll load as its last
 * rendered row nears the loaded end, and renders the infinite-scroll trailer.
 *
 * The grid keys this body by the kind of its source, so a new kind mounts a
 * new window and a new motion.
 *
 * @internal
 */
export function GridItemsWindow<T>({ source, rowWindow, ...context }: GridItemsWindowProps<T>) {
	const props = context.rowsProps

	const { visibleColumns: columns, pinning } = props

	// The last commit's window, which the motion reads when a group toggles.
	const record = useRef(NO_WINDOW_RECORD)

	const motionSource = useMemo(
		() => bodyMotionSource<T>(rowWindow.estimateSize),
		[rowWindow.estimateSize],
	)

	const { applied, motions, release, retain } = useGridWindowMotion(
		source,
		motionSource,
		record,
		rowWindow.scrollRef,
	)

	const flat = applied.kind === 'flat'

	// The open items, which the cursor walks. They build only when the applied
	// source changes, so a motion that starts or lands builds no new order. A
	// flat body builds no item list (see `flatItemList`).
	const openItems = useMemo(
		() => (flat ? null : gridBodyItems(applied, { keepCollapsed: false, motions: NO_MOTIONS })),
		[flat, applied],
	)

	// The items that the window renders: the open items, plus each closing row
	// while one closes.
	const list = useMemo(() => {
		if (applied.kind === 'flat') return flatItemList(applied)

		if (openItems && !hasClosing(motions)) return itemList(openItems)

		return itemList(gridBodyItems(applied, { keepCollapsed: false, motions }))
	}, [applied, motions, openItems])

	const itemWindow = useGridItemWindow(list, { ...rowWindow, measured: !flat }, record, {
		motions,
		release,
		retain,
	})

	// The cursor walks the open rows. A scroll frame keeps the same items.
	useGridCursorOrder(openItems, context.toggleCursor)

	// Fire the infinite-scroll load-more as the last rendered row nears the
	// loaded end; inert when `infiniteScroll` is null, as it is outside a flat
	// body. The window renders past the viewport by `overscan`, so the last
	// item's index leads the visible bottom, giving the fetch a head start. A
	// kept row after the window does not count.
	const { infiniteScroll, scrollRef } = rowWindow

	useGridInfiniteScroll({
		lastRenderedIndex: itemWindow.lastIndex,
		count: list.count,
		infiniteScroll,
		scrollRef,
	})

	// The rows render from the expansion that the motion applies.
	const expansion =
		applied.kind === 'detail' && props.expansion
			? { ...props.expansion, expanded: applied.expansion.expanded }
			: props.expansion

	const rendered: GridItemsRender<T> = {
		...context,
		rowsProps: { ...props, expansion },
		motions,
	}

	return (
		<GridWindowBody<T>
			{...itemWindow}
			columns={columns}
			pinning={pinning}
			itemCount={list.count}
			// Trailing row below the last rendered rows for the infinite-scroll
			// terminal states. A failed load, an in-flight batch (opt-in), or the
			// reached end, resolved in precedence order (see the trailer).
			trailer={
				infiniteScroll && (
					<GridInfiniteScrollTrailer<T>
						infiniteScroll={infiniteScroll}
						columns={columns}
						pinning={pinning}
						ariaRowIndex={ariaRowIndex(props.rowIndexOffset, list.count)}
					/>
				)
			}
			renderItem={(virtualItem) => {
				const item = list.at(virtualItem.index)

				if (!item) return null

				return renderBodyItem(item, rendered, {
					ref: flat ? undefined : itemWindow.measureRef,
					'data-index': virtualItem.index,
				})
			}}
		/>
	)
}
