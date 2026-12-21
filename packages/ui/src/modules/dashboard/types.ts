import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import type { FocusEvent, KeyboardEvent, ReactNode, RefObject } from 'react'
import type { Mount } from '../../primitives/mount'
import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'
import type { QueryGroup } from '../query/engine/types'
import type { DashboardTileProps } from './dashboard-tile'
import type { DashboardOffset } from './engine/dashboard-drag'
import type { DashboardCell, DashboardLayoutItem } from './engine/dashboard-layout'
import type { DashboardResizeEdge } from './engine/dashboard-resize'
import type { DashboardSelection } from './engine/dashboard-scope'
import type { DashboardSpecTile } from './engine/dashboard-spec'

/**
 * A value that the app can control, on the house `value` / `defaultValue` /
 * `onValueChange` triad. Omit `value` to let the dashboard hold the state.
 */
type DashboardBinding<T> = {
	/**
	 * The controlled value. `undefined` leaves the dashboard uncontrolled, and
	 * `null` keeps it controlled with no value.
	 */
	value?: T | null
	/** The initial value when uncontrolled. */
	defaultValue?: T
	/** Fires with each committed change. */
	onValueChange?: (value: T) => void
}

/**
 * The binding of the saved layout. It fires once for each committed change: a
 * drop, a pointer resize, a keyboard resize step, a step from the menu of a
 * tile or from a keyboard lift, or a tidy that moves a tile. A
 * tile with a fixed `ratio` emits no `h`.
 *
 * @remarks
 * Apply each value in `onValueChange` itself, in the same event. The board ends
 * the settle phase of a gesture on the next render. A value that arrives later
 * makes the moved tiles glide back, and then forward again.
 */
export type DashboardLayoutOptions = DashboardBinding<DashboardLayoutItem[]>

/**
 * The binding of the filter that the app owns. Edit it with `QueryBuilder`, and
 * each tile reads it through `useDashboardScope` or `useDashboardRows`.
 *
 * @remarks
 * Bind an optional filter as `value: spec.filter ?? null`. An `undefined` value
 * lets the board hold the filter itself. A filter that a tile set then stays
 * when the app clears its own filter.
 */
export type DashboardFilterOptions = DashboardBinding<QueryGroup>

/**
 * The binding of the cross-filter selections that the tiles make. The board
 * reads a value as given, so read a saved value through `parseDashboardSelection`.
 */
export type DashboardSelectionOptions = DashboardBinding<DashboardSelection[]>

/**
 * The commands that an app sends to a `Dashboard` through its `ref`, for example
 * from a toolbar next to the edit switch.
 */
export type DashboardHandle = {
	/**
	 * Packs the tiles upward, and commits the result through the layout binding.
	 * Each tile keeps its column and its span. It moves straight up until it meets
	 * a tile or the top edge, so each column keeps its order. A static tile never
	 * moves. The live region says how many tiles moved.
	 *
	 * @remarks
	 * The board never packs itself, so this is the one bulk move. It packs the
	 * saved layout, also in a projection and outside edit mode. A tile that is not
	 * mounted keeps its saved place. During a drag or a resize it does nothing.
	 *
	 * @returns Whether a tile moved.
	 */
	tidy: () => boolean
}

/** The payload when a drag, a keyboard lift, or a resize starts. */
export type DashboardGestureStart = {
	/** The id of the tile that the gesture moves. */
	id: string
	/**
	 * The saved layout at the start. The cancel of a pointer gesture commits
	 * nothing, so a change from outside during the gesture stays. Escape in a
	 * keyboard lift commits the layout from the start of the lift, but a tile that
	 * changed from outside during the lift keeps its cell. When these cells do not
	 * fit together, only the tile of the lift moves, to the free cell that is the
	 * nearest to its start.
	 */
	layout: readonly DashboardLayoutItem[]
}

/**
 * The payload when a drag, a keyboard lift, or a resize ends. A cancel and a gesture that changes
 * nothing both set `canceled`, so each start has exactly one end.
 *
 * @remarks
 * When the layout changes from outside during a pointer gesture, the gesture
 * ends as canceled and commits nothing. The outside change stays on the board.
 * A keyboard lift commits each step at once, so it has no drop to cancel. Its
 * end gives the saved layout at that time. It is canceled when no step moved
 * the tile, when Escape put the tile back, or when the last step put the cells
 * back to the start of the lift.
 *
 * When the `onValueChange` of the layout throws, the gesture still ends once,
 * and the board then throws the error again. An uncontrolled board keeps the new
 * layout. A controlled board keeps its `value`, so the end is canceled.
 */
export type DashboardGestureEnd = {
	/** The id of the tile that the gesture moved. */
	id: string
	/** Whether the gesture ended with no change. */
	canceled: boolean
	/** The saved layout after the gesture. */
	layout: readonly DashboardLayoutItem[]
}

/**
 * Draws the content of one spec tile. The tile reaches the renderer whole, so
 * a renderer reads `options` as its own shape.
 *
 * `options` arrives as `unknown`, because the dashboard cannot know what the app
 * saved. The cast belongs here, at the registration, where the kind and the
 * options are agreed. Return an element: its component reads the scope with
 * `useDashboardScope` or `useDashboardRows`, as in a JSX tile.
 *
 * @remarks
 * The renderer runs inside the error boundary and the Suspense boundary of its
 * tile. It runs again on each Suspense retry and on each Retry of the tile, so it
 * returns an element and never a promise. A widget that waits suspends inside
 * the component that the renderer returns, for example through `lazy` or `use` of
 * a cached promise.
 *
 * @example
 * ```tsx
 * const render: DashboardWidgetRenderer = (tile) => <Revenue {...(tile.options as RevenueOptions)} />
 * ```
 */
export type DashboardWidgetRenderer = (
	tile: DashboardSpecTile,
) => Exclude<ReactNode, Promise<unknown>>

/**
 * One widget kind: the renderer, and the demands that its tiles make of their
 * cells. Each demand is the `DashboardTile` prop of the same name, with the same
 * default. A kind with no `minWidth` thus gets the floor of 320 px. The type
 * takes no type parameter for its options, because a registry of mixed kinds
 * erases that parameter.
 */
export type DashboardWidget = Pick<
	DashboardTileProps,
	'ratio' | 'minWidth' | 'fitContent' | 'defaultSize' | 'minSize' | 'maxSize'
> & {
	/** Draws the content of each tile of this kind. */
	render: DashboardWidgetRenderer
	/**
	 * Draws the `widgetActions` of each tile of this kind: the controls of the
	 * widget that the header row draws. For a chart, return a
	 * `ChartHeaderActions` of the element that `render` returns.
	 */
	widgetActions?: DashboardWidgetRenderer
}

/**
 * The widget kinds that a board can draw, by name, and the fallback for a name
 * that no widget claims.
 */
export type DashboardWidgetRegistry = {
	/** The widget kinds by name. A name absent here falls to {@link DashboardWidgetRegistry.fallback}. */
	widgets: Readonly<Record<string, DashboardWidget>>
	/**
	 * Draws the content of a spec tile whose kind no widget claims. The tile keeps
	 * its cell and its chrome. Absent draws the stated line of the module. A spec
	 * tile whose content is held back or suspends shows the default placeholder.
	 */
	fallback?: DashboardWidgetRenderer
	/**
	 * When the content of each spec tile mounts, relative to the viewport. See the
	 * `mount` prop of `DashboardTile`.
	 * @defaultValue 'always'
	 */
	mount?: Mount
}

/** The steps of one pointer resize, which the press of its splitter calls. @internal */
export type DashboardResize = {
	move: (point: AxisPoint) => void
	/** Ends the resize, and commits its preview. */
	end: () => void
	/** Ends the resize as canceled, so the tile goes back to its start. */
	cancel: () => void
}

/** What `useDashboardResize` returns. @internal */
export type DashboardResizeHandlers = {
	/**
	 * Starts the pointer resize of the tile `id` from `edge` at a point, and
	 * returns its steps. Returns `null` when the tile cannot resize, or while
	 * another resize runs. The press of a splitter calls it (`useTouchAxis`),
	 * so the press holds the capture, the cursor, and Escape.
	 */
	startResize: (id: string, edge: DashboardResizeEdge, point: AxisPoint) => DashboardResize | null
	/**
	 * Resizes the span that `edge` drives toward `span`, in columns or rows, and
	 * commits it at once. A key on the splitter of the edge sets it.
	 */
	resizeTo: (id: string, edge: DashboardResizeEdge, span: number) => void
}

/** What `useDashboardSteps` returns. @internal */
export type DashboardStepHandlers = {
	/** The steps that change the board for the tile `id` now, in menu order. */
	tileSteps: (id: string) => DashboardTileStep[]
	/**
	 * Runs one step of the tile `id`, commits it at once, and tells the live
	 * region. It returns whether the board kept the step.
	 */
	stepTile: (id: string, step: DashboardTileStep) => boolean
	/**
	 * Commits `origin`, the saved cells from the start of a keyboard lift of the
	 * tile `id`, and tells the live region where the tile returned. A tile that
	 * changed from outside during the lift keeps its cell. When the start does not
	 * fit with these cells, only the tile `id` moves. It returns whether the board kept the return. It does nothing
	 * while a gesture owns the board.
	 */
	returnTile: (id: string, origin: readonly DashboardCell[]) => boolean
}

/**
 * One item of the menu of a tile. The four moves name the side of the screen,
 * and the four size steps name the span that changes.
 *
 * @internal
 */
export type DashboardTileStep =
	'left' | 'right' | 'up' | 'down' | 'wider' | 'narrower' | 'taller' | 'shorter'

/** What `useDashboardTileDrag` returns. @internal */
export type DashboardTileDrag = {
	/** Whether the store gesture drags this tile, or the keyboard lifts it. */
	dragging: boolean
	/**
	 * Whether the keyboard lifts this tile. Each step of a lift snaps the tile to
	 * its new cell, so the step can scroll the grip into view at once.
	 */
	lifted: boolean
	/** The clamped pointer offset while the tile is dragged, else `null`. */
	carried: DashboardOffset | null
	/** The ref for the tile shell. */
	setNodeRef: (element: HTMLElement | null) => void
	/** The tile shell, which `setNodeRef` holds. */
	node: RefObject<HTMLElement | null>
	/** The props for the drag grip: the pointer activator of dnd-kit, and the keyboard lift. */
	grip: {
		attributes: DraggableAttributes
		listeners: DraggableSyntheticListeners
		setActivatorNodeRef: (element: HTMLElement | null) => void
		onKeyDown: (event: KeyboardEvent<HTMLElement>) => void
		onBlur: (event: FocusEvent<HTMLElement>) => void
	}
}
