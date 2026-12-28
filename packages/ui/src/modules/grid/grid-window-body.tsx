'use client'

import { useMemo, useRef } from 'react'
import { manualSegmentOpen } from './engine/grid-group/segments'
import type { GridItemMotion, GridItemSource } from './engine/grid-items/items'
import {
	NO_MOTIONS,
	detailItemKey,
	flatItemList,
	gridItems,
	groupItemKey,
	groupRowKeys,
	itemList,
	leafItemKey,
	manualRowKeys,
	rowItemKey,
} from './engine/grid-items/items'
import { ariaRowIndex } from './engine/grid-row/shell'
import { GridInfiniteScrollTrailer } from './grid-infinite-scroll-trailer'
import type { GridItemRowContext } from './grid-item-utilities'
import { renderItemRow } from './grid-item-utilities'
import { GridWindowRows } from './grid-window-rows'
import { useGridCursorOrder } from './use-grid-cursor-order'
import { useGridInfiniteScroll } from './use-grid-infinite-scroll'
import type { GridWindowOptions, GridWindowView } from './use-grid-window'
import { NO_WINDOW_RECORD, useGridWindow } from './use-grid-window'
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

/** The open state of each client group: its id and whether it is open. @internal */
type GroupSnapshot = { ids: string[]; open: boolean[] }

/**
 * A snapshot of what is open in a source. `groups` is the state of each client
 * group, or the expanded key set of a server grouping, or `null` with no
 * groups. `panels` is the expanded key set of the detail panels, or `null`
 * with no panels. A flat or a sectioned body opens nothing. @internal
 */
type OpenSnapshot = {
	groups: GroupSnapshot | ReadonlySet<string | number> | null
	panels: ReadonlySet<string | number> | null
}

/** The expanded key set of the detail panels of a source, or `null`. @internal */
function panelSet<T>(source: GridItemSource<T>): ReadonlySet<string | number> | null {
	if (source.kind === 'detail') return source.expansion.expanded

	if (source.kind === 'flat' || source.kind === 'sectioned') return null

	return source.details?.expanded ?? null
}

/** The {@link OpenSnapshot} of a source. @internal */
function captureOpen<T>(source: GridItemSource<T>): OpenSnapshot {
	const panels = panelSet(source)

	if (source.kind === 'grouped') {
		return {
			groups: {
				ids: source.groups.map((group) => group.id),
				open: source.groups.map((group) => group.expanded),
			},
			panels,
		}
	}

	return { groups: source.kind === 'manual' ? source.expanded : null, panels }
}

/** Whether a source still opens what a snapshot holds, with no allocation. @internal */
function sameOpen<T>(captured: OpenSnapshot, source: GridItemSource<T>): boolean {
	if (captured.panels !== panelSet(source)) return false

	const { groups } = captured

	if (source.kind !== 'grouped')
		return groups === (source.kind === 'manual' ? source.expanded : null)

	if (!groups || !('ids' in groups) || groups.ids.length !== source.groups.length) return false

	return source.groups.every(
		(group, index) => groups.ids[index] === group.id && groups.open[index] === group.expanded,
	)
}

/** The leaf with this row key in an open group of a source, or `undefined`. @internal */
function openLeafByKey<T>(source: GridItemSource<T>, key: string | number) {
	if (source.kind === 'grouped') {
		for (const group of source.groups) {
			if (!group.expanded) continue

			const leaf = group.leaves.find((each) => each.key === key)

			if (leaf) return leaf
		}

		return undefined
	}

	if (source.kind !== 'manual') return undefined

	for (const segment of source.segments) {
		if (!manualSegmentOpen(segment, source.expanded)) continue

		const leaf = segment.leaves.find((each) => each.key === key)

		if (leaf) return leaf
	}

	return undefined
}

/**
 * The toggle unit of the detail panel with this row key. Its anchor is the
 * row, or the leaf in an open group. A panel in a closed group moves no row,
 * so it gives no unit. @internal
 */
function panelUnit<T>(source: GridItemSource<T>, key: string | number): GridToggleUnit | null {
	const rows = () => [detailItemKey(key)]

	if (source.kind === 'detail') return { anchor: rowItemKey(key), rows }

	const leaf = openLeafByKey(source, key)

	return leaf ? { anchor: leafItemKey(leaf.id), rows } : null
}

/** The toggle unit of the server group with this key. @internal */
function manualUnit<T>(
	source: Extract<GridItemSource<T>, { kind: 'manual' }>,
	key: string | number,
): GridToggleUnit | null {
	const segment = source.segments.find((each) => each.info?.key === key)

	if (!segment?.header) return null

	const { details } = source

	return { anchor: groupItemKey(segment.header.id), rows: () => manualRowKeys(segment, details) }
}

/**
 * Pushes a unit to `flips` for each key that leaves or joins a key set. A
 * closed unit reads the rows of the source that it closes in, which still
 * holds them. @internal
 */
function keyFlips(
	flips: GridMotionFlips<GridToggleUnit>,
	prev: ReadonlySet<string | number> | null,
	next: ReadonlySet<string | number> | null,
	unit: (key: string | number) => GridToggleUnit | null,
): void {
	if (!prev || !next || prev === next) return

	for (const key of prev) {
		const each = next.has(key) ? null : unit(key)

		if (each) flips.closed.push(each)
	}

	for (const key of next) {
		const each = prev.has(key) ? null : unit(key)

		if (each) flips.opened.push(each)
	}
}

/** The units that open and close between a snapshot and a source: groups, then panels. @internal */
function findFlips<T>(
	prev: OpenSnapshot,
	source: GridItemSource<T>,
): GridMotionFlips<GridToggleUnit> {
	const flips: GridMotionFlips<GridToggleUnit> = { opened: [], closed: [] }

	const { groups } = prev

	if (source.kind === 'grouped') {
		if (groups && 'ids' in groups) groupFlips(flips, groups, source)
	} else if (source.kind === 'manual' && groups && !('ids' in groups)) {
		keyFlips(flips, groups, source.expanded, (key) => manualUnit(source, key))
	}

	keyFlips(flips, prev.panels, panelSet(source), (key) => panelUnit(source, key))

	return flips
}

/** Pushes the client groups that open and close between a snapshot and a source. @internal */
function groupFlips<T>(
	flips: GridMotionFlips<GridToggleUnit>,
	prev: GroupSnapshot,
	source: Extract<GridItemSource<T>, { kind: 'grouped' }>,
): void {
	const was = new Map(prev.ids.map((id, index) => [id, prev.open[index]]))

	for (const group of source.groups) {
		const before = was.get(group.id)

		if (before === undefined || before === group.expanded) continue

		const unit = {
			anchor: groupItemKey(group.id),
			rows: () => groupRowKeys(group, source.totaled, source.details),
		}

		if (group.expanded) flips.opened.push(unit)
		else flips.closed.push(unit)
	}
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
): GridMotionSource<GridItemSource<T>, OpenSnapshot, GridToggleUnit, string> {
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

	// A group can hold more rows than one call takes as arguments.
	for (const key of keys) change.opened.push(key)

	if (!view || view.edge(unit.anchor) === 'above') return

	// The rows that fit in one viewport. Only these animate open.
	const bound = Math.ceil(view.viewport / Math.max(rowHeight, 1))

	change.entering.push(...keys.slice(0, bound))
}

/** Whether a row of `motions` closes. @internal */
function hasClosing(motions: ReadonlyMap<string, GridItemMotion>): boolean {
	for (const motion of motions.values()) if (motion.phase === 'closing') return true

	return false
}

/** Props for {@link GridWindowBody}. @internal */
type GridWindowBodyProps<T> = Omit<GridItemRowContext<T>, 'motions'> & {
	/** What the body shows. */
	source: GridItemSource<T>
	virtualize: GridWindowOptions
	/** The count of the loaded rows, before a client search or filter (see `useGridInfiniteScroll`). */
	loadedCount: number
}

/**
 * The Grid body over a window. It renders only the items of its source in view
 * plus overscan (see `gridItems`), and gives their order to the cursor. A
 * flat body assumes one row height until a row differs from it (see
 * `useGridRowHeight`), and then it measures each row. Every other body measures
 * each row, because a group header, a leaf, a total, a detail panel, and the
 * subtitle of a section do not share one height.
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
export function GridWindowBody<T>({
	source,
	virtualize,
	loadedCount,
	...context
}: GridWindowBodyProps<T>) {
	const props = context.rowsProps

	const { visibleColumns: columns, pinning } = props

	// The last commit's window, which the motion reads when a group toggles.
	const record = useRef(NO_WINDOW_RECORD)

	const motionSource = useMemo(
		() => bodyMotionSource<T>(virtualize.estimateSize),
		[virtualize.estimateSize],
	)

	const { applied, motions, release, retain } = useGridWindowMotion(
		source,
		motionSource,
		record,
		virtualize.scrollRef,
	)

	const flat = applied.kind === 'flat'

	const { mixed, ...windowOptions } = virtualize

	const measured = !flat || mixed

	// The open items, which the cursor walks. They build only when the applied
	// source changes, so a motion that starts or lands builds no new order. A
	// flat body builds no item list (see `flatItemList`).
	const openItems = useMemo(
		() => (flat ? null : gridItems(applied, { keepCollapsed: false, motions: NO_MOTIONS })),
		[flat, applied],
	)

	// The items that the window renders: the open items, plus each closing row
	// while one closes.
	const list = useMemo(() => {
		if (applied.kind === 'flat') return flatItemList(applied)

		if (openItems && !hasClosing(motions)) return itemList(openItems)

		return itemList(gridItems(applied, { keepCollapsed: false, motions }))
	}, [applied, motions, openItems])

	const gridWindow = useGridWindow(list, { ...windowOptions, measured }, record, {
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
	const { infiniteScroll, scrollRef } = virtualize

	useGridInfiniteScroll({
		lastRenderedIndex: gridWindow.lastIndex,
		rowKeys: props.rowKeys,
		loadedCount,
		infiniteScroll,
		scrollRef,
	})

	// The rows render from the expansion that the motion applies.
	const appliedPanels = panelSet(applied)

	const expansion =
		appliedPanels && props.expansion
			? { ...props.expansion, expanded: appliedPanels }
			: props.expansion

	const rendered: GridItemRowContext<T> = {
		...context,
		rowsProps: { ...props, expansion },
		motions,
	}

	return (
		<GridWindowRows<T>
			{...gridWindow}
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

				return renderItemRow(item, rendered, {
					ref: measured ? gridWindow.measureRef : undefined,
					'data-index': virtualItem.index,
				})
			}}
		/>
	)
}
