'use client'

import type { DndContextProps } from '@dnd-kit/core'
import { DndContext } from '@dnd-kit/core'
import type { CSSProperties, ComponentProps, ReactElement, ReactNode, Ref, RefObject } from 'react'
import {
	cloneElement,
	isValidElement,
	useCallback,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useControllable } from '../../hooks/use-controllable'
import { useReportedChange } from '../../hooks/use-reported-change'
import { useResizeObserver } from '../../hooks/use-resize-observer'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useControlLock } from '../../primitives/control/context'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import { k } from '../../recipes/kata/dashboard'
import type { AccessibleName } from '../../types/accessible-name'
import { flattenFragments, isElementOfType } from '../../utilities/children'
import type { QueryGroup } from '../query/engine/types'
import type { DashboardActions } from './context'
import {
	DashboardActionsContext,
	DashboardStoreContext,
	DashboardTileRankContext,
	useDashboardWidgets,
} from './context'
import { firstPaintRules } from './dashboard-first-paint'
import type { DashboardCommit } from './dashboard-gesture'
import { DashboardPlaceholder } from './dashboard-placeholder'
import type { DashboardTileProps } from './dashboard-tile'
import { DEFAULT_MIN_WIDTH, DashboardTile } from './dashboard-tile'
import type { DashboardTileDemandProps } from './dashboard-tiles'
import { DashboardTiles, findWidget, specTileDemands } from './dashboard-tiles'
import type {
	DashboardCell,
	DashboardLayoutItem,
	DashboardTileDemands,
	DashboardTileRank,
} from './engine/dashboard-layout'
import {
	DEFAULT_COLUMNS,
	ROW_SUBDIVISION,
	mergeLayout,
	sortByOrder,
	usableDemands,
} from './engine/dashboard-layout'
import type { DashboardSelection } from './engine/dashboard-scope'
import type { DashboardStore } from './engine/dashboard-store'
import { createDashboardStore } from './engine/dashboard-store'
import type {
	DashboardFilterOptions,
	DashboardGestureEnd,
	DashboardGestureStart,
	DashboardHandle,
	DashboardLayoutOptions,
	DashboardSelectionOptions,
	DashboardWidgetRegistry,
} from './types'
import { useDashboardDrag } from './use-dashboard-drag'
import { useDashboardHandle } from './use-dashboard-handle'
import { useDashboardLift } from './use-dashboard-lift'
import { useDashboardResize } from './use-dashboard-resize'
import { useDashboardSteps } from './use-dashboard-steps'

/** The gutter between tiles, in px. Each tile insets half of it on each side. */
const GAP = 12

/** The empty layout, shared so that an unset binding never changes identity. */
const EMPTY_LAYOUT: readonly DashboardLayoutItem[] = []

/** The empty selection list, shared for the same reason. */
const EMPTY_SELECTIONS: readonly DashboardSelection[] = []

/**
 * The inline style of the canvas. The canvas fills the container and does not
 * go past it, so a board flush with the viewport or a scroll box adds no
 * scroll. Each tile insets half the gutter on each side, so the outer cards
 * sit half a gutter in from the edges of the container. The row unit divides
 * the width of the container, so a row stays a quarter of the column pitch.
 *
 * The re-pack (`projected`) paints each shelf as one row of auto height. Each
 * tile takes at least the height of its row span, or the height of its content
 * when it fits or claims it. Each tile stretches to the height of its shelf.
 */
function canvasStyle(columns: number, projected: boolean): CSSProperties {
	return {
		gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
		gridAutoRows: projected ? 'auto' : 'var(--dashboard-row)',
		['--dashboard-row' as string]: `calc(100cqi / ${columns * ROW_SUBDIVISION})`,
		['--dashboard-gap' as string]: `${GAP}px`,
		['--dashboard-columns' as string]: columns,
	}
}

/**
 * The children in one flat list, through each Fragment. Each element takes its
 * key from {@link flattenFragments}, so the key is unique in the list and stays
 * with the element when a keyed Fragment moves.
 */
function flattenBoardChildren(children: ReactNode): ReactNode[] {
	return flattenFragments(children).map(({ node, key }) =>
		isValidElement(node) ? cloneElement(node, { key }) : node,
	)
}

/**
 * The tiles that the children declare: each `DashboardTile` child, also inside a
 * Fragment, and each spec tile of a `DashboardTiles` child. A spec tile reads
 * the widget of its kind in `widgets`. Each tile declares the demands that place
 * it, with the rank that it registers (`DashboardTileRank`).
 */
function declaredTiles(
	children: ReactNode,
	widgets: DashboardWidgetRegistry['widgets'],
): Map<string, DashboardTileDemands> {
	const declared = new Map<string, DashboardTileDemands>()

	// The demands that the tile registers from these props (`DashboardTile`).
	const add = (
		id: string,
		{
			ratio,
			minWidth = DEFAULT_MIN_WIDTH,
			defaultSize,
			minSize,
			maxSize,
		}: DashboardTileDemandProps,
		rank: DashboardTileRank,
	) => {
		declared.set(id, usableDemands({ ratio, minWidth, defaultSize, minSize, maxSize, rank }))
	}

	flattenBoardChildren(children).forEach((node, slot) => {
		if (isElementOfType(node, DashboardTile)) add(node.props.id, node.props, [slot, 0, 0])

		if (isElementOfType(node, DashboardTiles)) {
			node.props.tiles.forEach((tile, index) => {
				const widget = findWidget(widgets, tile.widget)

				add(tile.id, specTileDemands(tile, widget), [slot, 0, index])
			})
		}
	})

	return declared
}

/**
 * The children with each `DashboardTile` in reading order, also a tile inside a
 * Fragment. The tiles trade their slots among themselves, and each other child
 * keeps its slot. Each tile takes a key from its id, so a move keeps its state.
 * React focuses a moved element again after the commit, so a move keeps the focus too.
 *
 * @remarks
 * The children flatten through each Fragment, and each other element takes a key
 * from its Fragment path. A component that renders a tile keeps its own slot.
 *
 * Each element goes inside a rank provider with its slot in the markup, and not
 * with the slot that the reading order gives it. A tile with no entry thus takes
 * its row in markup order. The provider of each other element, such as a
 * component, is grouped. Each `DashboardTiles` and each tile in it then takes a
 * group of the slot when it mounts.
 */
function inReadingOrder(children: ReactNode, order: readonly string[]): ReactNode[] {
	const items = flattenBoardChildren(children)

	const slots = items.flatMap((child, index) =>
		isElementOfType(child, DashboardTile) ? [index] : [],
	)

	// The markup slot of each tile, in reading order.
	const sources = sortByOrder(
		slots,
		order,
		(slot) => (items[slot] as ReactElement<DashboardTileProps>).props.id,
	)

	// The markup slot of the element that each slot of the result holds.
	const from = new Map(slots.map((slot, index) => [slot, sources[index] ?? slot]))

	return items.map((_, index) => {
		const slot = from.get(index) ?? index

		const child = items[slot]

		if (!isValidElement(child)) return child

		const isTile = isElementOfType(child, DashboardTile)

		const key = isTile ? `tile:${child.props.id}` : child.key

		return (
			<DashboardTileRankContext
				key={key}
				value={{ rank: [slot, 0, 0], grouped: !isTile && !isElementOfType(child, DashboardTiles) }}
			>
				{isTile ? cloneElement(child, { key }) : child}
			</DashboardTileRankContext>
		)
	})
}

/**
 * Props for {@link Dashboard}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`), because the dashboard is a landmark region. The
 * `<section>` takes the rest. The board gives `ref`, `onDragStart`, and
 * `onDragEnd` a meaning of its own.
 */
export type DashboardProps = AccessibleName &
	Omit<ComponentProps<'section'>, 'ref' | 'onDragStart' | 'onDragEnd'> & {
		/**
		 * The saved layout. It fires once for each committed change: a drop, a pointer
		 * resize, a keyboard resize step, a step from the menu of a tile or from a
		 * keyboard lift, or a tidy that moves a tile. A step fires no gesture event
		 * of its own: a lift fires `onDragStart` and `onDragEnd` around its steps.
		 * Omit it to let
		 * the dashboard hold the layout, and each tile with no entry takes a new row.
		 * Apply each value in the same event, as {@link DashboardLayoutOptions} says.
		 */
		layout?: DashboardLayoutOptions
		/** The filter that the app owns. The tiles read it through the scope hooks. */
		filter?: DashboardFilterOptions
		/**
		 * The cross-filter selections that the tiles make. Bind it to save or reset
		 * them. Read a saved value through `parseDashboardSelection`, which drops each
		 * malformed selection.
		 */
		selection?: DashboardSelectionOptions
		/**
		 * Turns on edit mode. The column guides show, each tile gets a drag grip and
		 * resize splitters, and the content of each tile goes inert. A drag starts only
		 * from the grip, so the rest of a tile keeps touch scrolling. Edit mode never
		 * changes a tile size, so no widget re-lays out on the switch. While the
		 * responsive projection is on screen, a drag reorders the tiles as a list, and
		 * the drop saves the new reading order. The re-pack shows no column guides
		 * and no resize splitters. When edit mode ends, or when the board unmounts, a
		 * live drag or resize ends as canceled.
		 * @defaultValue false
		 */
		editing?: boolean
		/**
		 * The column count. The default divides into halves, thirds, quarters, sixths,
		 * and eighths. A saved entry that does not fit the count clamps into it. When
		 * the clamp puts a tile on another tile, the tile takes a new row under the
		 * lowest tile. The next commit saves that place.
		 * @defaultValue 24
		 */
		columns?: number
		/**
		 * Fires when a pointer drag or a keyboard lift of a tile starts. Pair it with
		 * `onDragEnd` to bracket the move. A step from the menu of a tile is not a
		 * drag, and fires neither.
		 */
		onDragStart?: (event: DashboardGestureStart) => void
		/**
		 * Fires when a pointer drag or a keyboard lift of a tile ends, with
		 * `canceled` when it changed nothing. A drop, a cancel, a blur, an edit
		 * exit, a lock, and an unmount each end it, and a pointer drag ends a lift
		 * before it starts. Each start has exactly one end. A lift commits each
		 * step, so its end comes after the last `layout` change of the lift.
		 */
		onDragEnd?: (event: DashboardGestureEnd) => void
		/** Fires when a pointer resize starts. */
		onResizeStart?: (event: DashboardGestureStart) => void
		/** Fires when a pointer resize ends, with `canceled` when it changed nothing. */
		onResizeEnd?: (event: DashboardGestureEnd) => void
		/** Fires when a tile boundary catches an error, for a log or a report. */
		onTileError?: (id: string, error: unknown) => void
		/**
		 * Fires when the responsive projection changes: `true` when the board
		 * paints the re-pack, and `false` when the saved layout returns. In the
		 * re-pack, edit mode only reorders the tiles, so use it to hide a control that
		 * resizes a tile. The server and the first render cannot
		 * measure, so they report the saved layout, also where a container query
		 * paints the re-pack. The first call comes only after a measurement projects.
		 */
		onProjectedChange?: (projected: boolean) => void
		/** Receives the commands of the board, such as {@link DashboardHandle.tidy}. */
		ref?: Ref<DashboardHandle>
		/**
		 * The tiles: `DashboardTile` elements and `DashboardTiles`, in any order. The
		 * board renders the tiles in reading order, by row and then by column. In
		 * edit mode the markup holds still, and the new order takes effect when edit
		 * mode ends.
		 *
		 * @remarks
		 * The order reaches each `DashboardTile` child, also inside a Fragment. A
		 * component that renders a tile keeps its own slot. `DashboardTiles` orders
		 * only its own tiles, so a board with JSX tiles and spec tiles orders each group apart.
		 *
		 * The tiles with no layout entry take their new rows in markup order. That
		 * order reads the children, then the `tiles` of each `DashboardTiles`. The
		 * server paints each tile at its place only when the children hold it, so a
		 * tile that a component renders logs an error in development. In one
		 * component, each `DashboardTiles` and each `DashboardTile` takes its place when
		 * it mounts, and the elements of one commit keep their markup order. An element
		 * that mounts after the others of its component goes after them. A reload gives
		 * the markup order only when they all mount in one commit. A new spec tile keeps
		 * its place in `tiles`.
		 */
		children?: ReactNode
	}

/**
 * A board of tiles that arranges widgets and shares one filter scope between
 * them. The dashboard imports no widget, and no widget needs dashboard code:
 * each `DashboardTile` owns its chrome, and the scope hooks carry the filter.
 *
 * The title of each tile is a level 3 heading. Each tile takes the density step
 * of the nearest density scope, so the title, the pads, and the radius follow
 * the density of the page. For smaller tiles, put the board in a
 * `DensityProvider`.
 *
 * A full board stays full after each move, and the tiles show their new places
 * before the drop. A tile that leaves a row gives its width to that row, and a
 * tile that joins a row takes a share of it. When the row has no room for one more
 * tile, the tile changes places with a tile of the row. Between two rows, a tile
 * gets a row of its own. An edge that a resize moves is shared with the tiles on its other side,
 * and the bottom edge of a row moves for the full row. The end edge of the board
 * does not move, so the last tile of a row has no splitter there. A static tile
 * keeps its cell, and an edge stops where a tile reaches its smallest or its
 * largest span. A cancel puts each tile back.
 *
 * With no gesture, the board never moves a tile. What you save is what renders,
 * gaps included. To close the gaps, call `tidy` on the `ref`
 * ({@link DashboardHandle}). A saved layout can hold tiles that interlock, so that
 * no straight line divides them into rows. On such a board, a move changes only
 * the moved tile, or it reorders two equal tiles.
 *
 * One gesture owns the board at a time, so the board refuses a second gesture
 * until the first one ends. Escape cancels a live gesture, and a dialog, sheet,
 * or drawer around the board stays open.
 *
 * The board is a CSS grid whose rows follow the container width. When the
 * container renders a tile under its `minWidth`, the board paints a re-pack of
 * the same layout, and it never saves the re-pack. The server cannot measure,
 * so the board writes each step of the re-pack as a container query. The first
 * paint is therefore the re-pack that the first measurement keeps, on a phone
 * and on a desktop alike.
 *
 * The re-pack holds for 24 px past the width at which each tile fits. A classic
 * scrollbar up to 24 px wide that comes and goes with the re-pack therefore
 * cannot switch the board on each frame. A wider scrollbar, such as a styled
 * `::-webkit-scrollbar`, can switch it. Give such a scroll box
 * `scrollbar-gutter: stable`.
 *
 * @remarks The board is a query container at the full width of its parent, so
 * its content gives it no width. Give it a parent with a definite width. In a
 * parent that sizes to its content, the board gets only the width that the
 * other content of that parent gives.
 *
 * The server markup and the container queries read the demands of the tiles in
 * the children of the board, and the widget kinds of a `DashboardWidgetProvider`
 * around the board. A tile that a component renders hides from that read, so it
 * takes its place only when it mounts, and in development it logs an error. A
 * tile with `fitContent`, or a tile whose widget claims the height of its
 * content, takes that height from the first paint. A tile under `lazy` or
 * `active` keeps the size of its cell.
 *
 * @example
 * ```tsx
 * <Dashboard aria-label="Sales" editing={editing} layout={{ value: layout, onValueChange: setLayout }}>
 *   <DashboardTile id="revenue" title="Revenue" ratio={16 / 9}>
 *     <RevenueChart />
 *   </DashboardTile>
 * </Dashboard>
 * ```
 */
export function Dashboard({
	layout,
	filter,
	selection,
	editing = false,
	columns = DEFAULT_COLUMNS,
	onDragStart,
	onDragEnd,
	onResizeStart,
	onResizeEnd,
	onTileError,
	onProjectedChange,
	ref,
	className,
	children,
	...props
}: DashboardProps) {
	const [layoutValue, setLayoutValue] = useControllable<DashboardLayoutItem[]>({
		value: layout?.value,
		defaultValue: layout?.defaultValue,
		onValueChange: (next) => layout?.onValueChange?.(next ?? []),
	})

	const [filterValue, setFilterValue] = useControllable<QueryGroup>({
		value: filter?.value,
		defaultValue: filter?.defaultValue,
		onValueChange: (next) => {
			if (next != null) filter?.onValueChange?.(next)
		},
	})

	const [selectionValue, setSelectionValue] = useControllable<DashboardSelection[]>({
		value: selection?.value,
		defaultValue: selection?.defaultValue,
		onValueChange: (next) => selection?.onValueChange?.(next ?? []),
	})

	const { widgets } = useDashboardWidgets()

	// The children and the layout of the mount. Both serve only the paint before the first
	// measurement, so a later change of either one needs no new read.
	const [declared] = useState(() => declaredTiles(children, widgets))

	const scope = useId()

	const [store] = useState(() =>
		createDashboardStore({
			columns,
			gap: GAP,
			editing,
			layout: layoutValue ?? EMPTY_LAYOUT,
			demands: new Map(),
			declared,
			width: 0,
			gesture: null,
			filter: filterValue,
			selections: selectionValue ?? EMPTY_SELECTIONS,
		}),
	)

	const [firstPaint] = useState(() =>
		firstPaintRules(scope, {
			cells: store.getInitialView().canonical,
			demands: declared,
			columns,
			gap: GAP,
		}),
	)

	// On an unmount, this cleanup runs first and closes the store, so each tile that
	// unregisters after it wakes no reader. When the effects mount again, as under
	// StrictMode, the tiles register before the board, and the open catches up.
	useLayoutEffect(() => {
		store.open()

		return store.close
	}, [store])

	useLayoutEffect(() => store.setState({ columns, editing }), [store, columns, editing])

	// A commit bumps this count. The effect below writes each new layout into the
	// store. After a commit, the same write also ends the settle phase. The render
	// then holds the committed layout, or the layout that stays when a controlled
	// app declined it.
	const [settled, setSettled] = useState(0)

	const handled = useRef(0)

	useLayoutEffect(() => {
		const settling = settled !== handled.current

		handled.current = settled

		store.setState({ layout: layoutValue ?? EMPTY_LAYOUT, ...(settling ? { gesture: null } : {}) })
	}, [store, settled, layoutValue])

	useLayoutEffect(() => store.setState({ filter: filterValue }), [store, filterValue])

	useLayoutEffect(
		() => store.setState({ selections: selectionValue ?? EMPTY_SELECTIONS }),
		[store, selectionValue],
	)

	const controlled = layout?.value !== undefined

	const commit = useCallback(
		(cells: readonly DashboardCell[]): DashboardCommit => {
			const { layout: saved, demands } = store.getState()

			const next = mergeLayout(saved, cells, demands)

			// The count goes up first, so an onValueChange that throws still ends the settle phase.
			setSettled((count) => count + 1)

			try {
				setLayoutValue(next)
			} catch (error) {
				// useControllable writes its own state before it calls onValueChange. So an
				// uncontrolled board keeps the layout, and a controlled board keeps its value.
				return controlled
					? { layout: saved, kept: false, failure: { error } }
					: { layout: next, kept: true, failure: { error } }
			}

			return { layout: next, kept: true }
		},
		[store, setLayoutValue, controlled],
	)

	const canvasRef = useRef<HTMLDivElement>(null)

	// The canvas is the measured box: it fills the container, so its width over the
	// column count is the column pitch.
	useResizeObserver(canvasRef, () => {
		const width = canvasRef.current?.clientWidth ?? 0

		if (width !== store.getState().width) store.setState({ width })
	})

	const { lift, endLift, readOutside, readStart, commitStep } = useDashboardLift({
		store,
		commit,
		onDragStart,
		onDragEnd,
	})

	const { context: dndContextProps, cancelDrag } = useDashboardDrag({
		store,
		canvasRef,
		commit,
		onDragStart,
		onDragEnd,
		endLift,
	})

	const { startResize, resizeTo } = useDashboardResize({
		store,
		canvasRef,
		commit,
		onResizeStart,
		onResizeEnd,
	})

	const { tileSteps, stepTile, returnTile } = useDashboardSteps({
		store,
		canvasRef,
		commit: commitStep,
		readOutside,
		readStart,
	})

	useDashboardHandle({ ref, store, commit })

	// It reads the newest reporter, and its identity holds for the mount.
	const reportError = useStableEvent((id: string, error: unknown) => onTileError?.(id, error))

	// A lock, such as a `Form` while a submit runs, stops each layout gesture as
	// an edit exit does. A key does not step, and the effect below cancels a live
	// drag. The splitters and the grip of a tile read the lock
	// themselves, so a splitter cancels its own resize.
	const locked = useControlLock()

	const readLocked = useStableEvent(() => locked)

	const lockedSteps = useMemo(
		() => ({
			resizeTo: (...args: Parameters<typeof resizeTo>) => {
				if (!readLocked()) resizeTo(...args)
			},
			stepTile: (...args: Parameters<typeof stepTile>) => !readLocked() && stepTile(...args),
			returnTile: (...args: Parameters<typeof returnTile>) => !readLocked() && returnTile(...args),
		}),
		[resizeTo, stepTile, returnTile, readLocked],
	)

	const actions = useMemo<DashboardActions>(
		() => ({
			startResize,
			resizeTo: lockedSteps.resizeTo,
			tileSteps,
			stepTile: lockedSteps.stepTile,
			returnTile: lockedSteps.returnTile,
			setFilter: (next) => setFilterValue(next),
			updateSelections: (update) => setSelectionValue((prev) => update(prev ?? [])),
			reportError,
			lift,
		}),
		[startResize, lockedSteps, tileSteps, setFilterValue, setSelectionValue, reportError, lift],
	)

	// The root reads flags only, so a preview never renders the root again.
	const readEditable = () => store.getView().editable

	const editable = useSyncExternalStore(store.subscribe, readEditable, readEditable)

	// A drag needs edit mode and no lock, and its sensors outlive the tile and the
	// board. So an edit exit, a lock, or an unmount ends a live drag as canceled. A
	// resize ends with its splitter, which an edit exit removes.
	useLayoutEffect(() => {
		if (!editable || locked) cancelDrag()

		return cancelDrag
	}, [editable, locked, cancelDrag])

	return (
		<DashboardStoreContext value={store}>
			<DashboardActionsContext value={actions}>
				<DashboardCanvas
					{...props}
					store={store}
					scope={scope}
					firstPaint={firstPaint}
					columns={columns}
					canvasRef={canvasRef}
					dnd={dndContextProps}
					onProjectedChange={onProjectedChange}
					className={className}
				>
					{children}
				</DashboardCanvas>
			</DashboardActionsContext>
		</DashboardStoreContext>
	)
}

/** Props for {@link DashboardCanvas}. @internal */
type DashboardCanvasProps = Omit<ComponentProps<'section'>, 'ref'> & {
	store: DashboardStore
	/** The scope of the first paint rules. */
	scope: string
	firstPaint: string
	columns: number
	canvasRef: RefObject<HTMLDivElement | null>
	/** The props of `DndContext`, which holds the tiles. */
	dnd: DndContextProps
	onProjectedChange?: (projected: boolean) => void
}

/**
 * The section and the canvas of a {@link Dashboard}. It reads the flags of the
 * store that the canvas paints, so a change of a flag renders this part and not
 * the root. The width of the canvas and the re-pack change after hydration, so
 * the root must not read them.
 *
 * `DndContext` holds only the tiles. Each render of `DndContext` gives its
 * contexts new values. A new value makes each tile boundary that did not
 * hydrate yet hydrate at once, and each of these hydrations starts the render
 * again. The canvas keeps the same tiles while the children and the order stay
 * the same, so `DndContext` does not render again. Thus a render of the root,
 * as when the app renders the board again with the same children, does not make
 * the tiles hydrate.
 *
 * @internal
 */
function DashboardCanvas({
	store,
	scope,
	firstPaint,
	columns,
	canvasRef,
	dnd,
	onProjectedChange,
	className,
	children,
	...props
}: DashboardCanvasProps) {
	const readEditable = () => store.getView().editable

	const editable = useSyncExternalStore(store.subscribe, readEditable, readEditable)

	// A width of 0 is the server, or a container that does not render.
	const readMeasured = () => store.getState().width > 0

	const measured = useSyncExternalStore(store.subscribe, readMeasured, readMeasured)

	const readProjected = () => store.getView().projected

	const projected = useSyncExternalStore(store.subscribe, readProjected, readProjected)

	// The first render paints the saved layout, so the mount value is `false` and the
	// app hears only a change.
	useReportedChange(projected, onProjectedChange)

	const readOrder = () => store.getView().order

	const order = useSyncExternalStore(store.subscribe, readOrder, readOrder)

	const tiles = useMemo(() => inReadingOrder(children, order), [children, order])

	const [board, setBoard] = useState<HTMLElement | null>(null)

	// A control of a tile can unmount with the focus: the grip or a splitter when
	// edit mode ends, Clear when the selection clears. The focus then goes to the
	// board, so it never falls to the page. The remove control gives the focus to
	// a grip before the tile goes.
	useFocusKeep(board)

	return (
		<section
			{...props}
			ref={setBoard}
			data-slot="dashboard"
			data-editing={dataAttr(editable)}
			data-dashboard={scope}
			// The focus lands here when a remove takes away the last tile, and when
			// a focused control of a tile unmounts.
			tabIndex={-1}
			className={cn('@container w-full', className)}
		>
			{firstPaint !== '' && <style>{firstPaint}</style>}

			<div
				ref={canvasRef}
				data-slot="dashboard-canvas"
				data-measured={dataAttr(measured)}
				style={canvasStyle(columns, projected)}
				// The column guides belong to the saved layout, and not to the re-pack.
				className={k({ editable: editable && !projected }).base}
			>
				<DndContext {...dnd}>{tiles}</DndContext>

				<DashboardPlaceholder />
			</div>
		</section>
	)
}
