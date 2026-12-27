'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode } from 'react'
import { useCallback, useId, useMemo, useState } from 'react'
import { Placeholder } from '../../components/placeholder'
import { cn } from '../../core/cn'
import type { Mount } from '../../primitives/mount'
import { k } from '../../recipes/kata/dashboard'
import { hasContent } from '../../utilities/children'
import { useDashboardActions } from './context'
import { DashboardTileCard } from './dashboard-tile-card'
import { DashboardTileEdges } from './dashboard-tile-edges'
import type { DashboardTileSize } from './engine/dashboard-layout'
import { gridArea, shelfPaint, usableRatio } from './engine/dashboard-layout'
import type { DashboardResizeEdge } from './engine/dashboard-resize'
import type { DashboardState, DashboardView } from './engine/dashboard-store'
import { useDashboardFlip } from './use-dashboard-flip'
import { useDashboardStore } from './use-dashboard-store'
import { useDashboardTileCell } from './use-dashboard-tile-cell'
import { useDashboardTileDrag } from './use-dashboard-tile-drag'

/**
 * The minimum content width of a tile, in px: about where a chart with a legend stays legible.
 *
 * @internal
 */
export const DEFAULT_MIN_WIDTH = 320

/** Whether the gestures of the board are live. */
const selectEditable = (view: DashboardView) => view.editable

/** Whether the board paints the responsive re-pack. */
const selectProjected = (view: DashboardView) => view.projected

/**
 * The height of a tile in the re-pack. A held tile keeps the size of its cell,
 * because its content is not there to give a height (`mount`). Another tile
 * takes the height of its content, with `fitContent` or when its widget claims it.
 */
function tileHeight(mount: Mount, fitContent: boolean) {
	if (mount !== 'always') return 'cell'

	return fitContent ? 'fit' : 'claim'
}

/** Whether a gesture runs in the responsive re-pack. */
const selectStacked = (view: DashboardView, state: DashboardState) =>
	view.projected && state.gesture !== null

/**
 * Whether a tile draws a header row. A tile with standard controls always has
 * one, so its content box keeps its height when the controls swap on the switch
 * of edit mode.
 */
function hasHeaderRow(props: DashboardTileProps): boolean {
	const { title, description, hint, actions, onRemove, onDuplicate, expandable } = props

	return (
		[title, onRemove, onDuplicate].some((part) => part !== undefined) ||
		[description, hint, actions].some(hasContent) ||
		expandable === true
	)
}

/** Props for {@link DashboardTile}. */
export type DashboardTileProps = {
	/**
	 * The stable id that joins the tile to its layout entry. It must be unique on
	 * the board, spec tiles included. In development, a repeated id logs an error.
	 */
	id: string
	/**
	 * The heading of the tile. It names the tile for assistive tech and in the
	 * live region. A widget inside a titled tile needs no title of its own.
	 */
	title?: string
	/**
	 * A muted line under the title: a unit, a period, or a caveat.
	 *
	 * @remarks
	 * The description has its own error boundary and Suspense boundary, in the
	 * header row and in the expand dialog. When it throws, it goes away, and
	 * `onTileError` receives the error. A new element does not bring it back. A
	 * render with no `description`, or a new mount of the tile, does. The expand
	 * dialog tries it again each time it opens. While it suspends, it shows nothing.
	 */
	description?: ReactNode
	/**
	 * A hint about the tile, such as how to use its widget. An info button after
	 * the title shows it in a tooltip, on the board and in the expand dialog. A
	 * hover opens the tooltip on a device with a mouse, and a tap opens it on a
	 * touch screen. A keyboard focus opens it on each device. When the title
	 * truncates, the button stays next to its end.
	 *
	 * @remarks
	 * The hint has its own error boundary and Suspense boundary, as the
	 * description has. When it throws, it goes away, and `onTileError` receives
	 * the error.
	 *
	 * The hint shows in edit mode too. A hint about the use of the widget does
	 * not apply in edit mode, because the content is inert. Give such a hint
	 * only at rest: `hint={editing ? undefined : hint}`. When the hint is the
	 * only part of the header row, the row then goes away in edit mode, and the
	 * content box gets taller. Give such a tile a title.
	 */
	hint?: ReactNode
	/**
	 * Controls in the header row after the title, for example a menu or a badge. They
	 * stay live in edit mode, and a press on them or in their portal starts no drag.
	 *
	 * @remarks
	 * The controls have their own error boundary and Suspense boundary. When they
	 * throw, they go away, and `onTileError` receives the error. A new element does
	 * not bring them back. A render with no `actions`, or a new mount of the tile,
	 * does. While they suspend, they show nothing.
	 */
	actions?: ReactNode
	/**
	 * The controls of the widget that the header row draws, after the actions.
	 * For a chart, give a `ChartHeaderActions` of the chart element. The header
	 * row then draws the View data button and the touch menu button of the
	 * chart, also in the server render, and the chart draws no copy of them.
	 * Give only the controls of the widget in the tile, because the widget
	 * trusts the tile to draw them. Without it, the widget keeps its controls in
	 * its own layout: a chart draws its View data button in its own header.
	 *
	 * @remarks
	 * The controls show only at rest, and only on a tile with a header row. The
	 * expand dialog draws them in its title row too. They hide while the tile
	 * shows its error state. They read the scope of the tile
	 * (`useDashboardScope`, `useDashboardRows`), as the widget does, so a chart
	 * element can take the same data. A chart with no rows then draws no View
	 * data button. They have their own quiet error boundary, as the actions do.
	 * When they throw, `onTileError` receives the error, and the widget draws its
	 * own controls again until the tile mounts again. In edit mode the content is
	 * inert, so the tile draws no control of its widget. A widget that gives its
	 * controls through `useHeaderActions`, such as a chart, then draws none of
	 * its own.
	 */
	widgetActions?: ReactNode
	/**
	 * Fixes the `width / height` ratio of the cell of the tile, for example `16 / 9`
	 * for a chart. The ratio gives the lowest height, and the tile stretches to the
	 * height of its row. The header row comes out of the cell, so the content box is
	 * wider than the ratio. A chart in it keeps its own ratio and caps at the box.
	 * In the re-pack, the tile stretches to a taller tile of its shelf.
	 * The saved layout stores a height only for a tile that its row stretches.
	 * Omit it for a free-form tile, which resizes on both axes. A value that is not
	 * a finite number above 0, such as the 0/0 of an image before it loads, counts
	 * as no ratio.
	 */
	ratio?: number
	/**
	 * The narrowest content width in px at which the content stays legible. A
	 * resize never goes under it. When the container renders the tile narrower,
	 * the board re-packs so that the tile gets this width. A value that is not a
	 * finite number of 0 or more puts no floor on the width. It does not take the default.
	 * @defaultValue 320
	 */
	minWidth?: number
	/**
	 * Gives the tile the height of its content in the re-pack of a narrow board.
	 * The tile then grows to the height of its shelf, and the page has no scroll
	 * region inside a scroll region. CSS sets the height, so the first paint on
	 * the server is the final height. The saved layout ignores it.
	 *
	 * @remarks
	 * Write the widget so that it fits a box of fixed height and a box of auto
	 * height with the same markup. An example is a stat over a trend chart in a
	 * column, with `aspectRatio="3/1"` and `flex-1 min-h-0` on the chart. In the
	 * flow, the chart takes the height that its ratio gives its width. In a tile of
	 * fixed height, it fills the room that the stat leaves. A widget that
	 * stamps `data-content-height` on its root gets the same height from the
	 * first paint. A tile under `lazy` or `active` keeps the height of its cell
	 * (`mount`).
	 * @defaultValue false
	 */
	fitContent?: boolean
	/**
	 * The span of the tile in grid units when the layout holds no entry for it.
	 * The tile takes a new row under the lowest tile at this span, and the first
	 * commit writes its entry. `h` counts only for a free-form tile.
	 * @defaultValue `{ w: 8, h: 18 }`
	 */
	defaultSize?: DashboardTileSize
	/**
	 * The smallest span of the tile in grid units. A resize never goes under it,
	 * and a new tile takes at least this span. Each axis is optional. A tile with
	 * a fixed `ratio` ignores `h`, because its width sets its height.
	 * A fraction rounds to a whole span.
	 *
	 * @remarks
	 * The saved layout renders as saved, so an entry under the limit keeps its
	 * span until a resize. The width floor is the larger of `minSize.w` and the
	 * span that `minWidth` needs. The re-pack of a narrow container ignores the
	 * limits, because it fills each shelf.
	 */
	minSize?: Partial<DashboardTileSize>
	/**
	 * The largest span of the tile in grid units. A resize never goes over it, and
	 * a new tile takes at most this span. Each axis is optional. A tile with a
	 * fixed `ratio` ignores `h`. When a minimum is larger than its maximum, the
	 * minimum wins.
	 * A fraction rounds to a whole span.
	 */
	maxSize?: Partial<DashboardTileSize>
	/**
	 * When the content mounts, relative to the viewport. `lazy` holds the content
	 * back until the tile comes near the viewport, and then keeps it. `active` also
	 * unmounts it when the tile leaves. A held tile shows its `fallback`, and its
	 * cell keeps the space.
	 *
	 * A held tile keeps the size of its cell also in the re-pack of a narrow
	 * board. The size of the content is unknown until it mounts, so `fitContent`
	 * and a claim of the height of the content do not apply under `lazy` and
	 * `active`. Thus the content does not move the board when it mounts.
	 *
	 * @remarks
	 * Under `lazy` and `active`, the server renders the fallback. The content
	 * mounts on the client after hydration. The default is `always`, because most
	 * of a board is on screen at load. A `lazy` default adds an observer and a
	 * placeholder to each visible tile to save the few tiles below the fold.
	 * @defaultValue 'always'
	 */
	mount?: Mount
	/** What the tile shows while its content suspends or is held back. Defaults to a placeholder block. */
	fallback?: ReactNode
	/**
	 * Fires when the user presses the remove control. When set, edit mode shows that
	 * control in the header row. The app owns the tile list, so it does the remove:
	 * for a spec tile, with `removeSpecTile`. For a JSX tile, also drop its entry
	 * from the saved layout. Else a later tile with that id takes its stale place.
	 * The focus moves to the grip of a neighbor tile.
	 */
	onRemove?: () => void
	/**
	 * Fires when the user presses the duplicate control. When set, edit mode shows
	 * that control in the header row. For a spec tile, do the copy with
	 * `duplicateSpecTile`.
	 */
	onDuplicate?: () => void
	/**
	 * Shows an expand control at rest. It opens the content in a dialog, at a
	 * larger size, in the scope of the same tile. A widget that fills its box
	 * gets the room that the dialog leaves at the full height of the dialog. A
	 * widget that stamps `data-content-height`, such as a chart with a ratio,
	 * takes the height of its content there. Its cap is 70% of the viewport
	 * height or 40rem, whichever is less. When edit mode starts, an open dialog closes.
	 * The focus then moves to the grip of the tile. A tile with no grip, such as a
	 * tile with a `static` layout entry, gives the focus to the board.
	 *
	 * On a coarse pointer, widget actions with a fullscreen view of their own,
	 * such as a chart with its menu button, hide the expand control, so the tile
	 * shows one way to go large.
	 * @defaultValue false
	 */
	expandable?: boolean
	/**
	 * Fires when the reader clears a selection that the app holds and the tile
	 * shows, such as an active chat citation. While it is set, the header row shows the Clear control, as it
	 * does for a cross-filter selection of the tile. A press calls it, and also
	 * clears the cross-filter selection of the tile. Give `undefined` when the
	 * tile shows no such selection.
	 *
	 * @remarks
	 * The Clear control is in the header row, so a tile with no header row shows
	 * no Clear. Give the tile a `title` when it can hold a selection. The header
	 * row does not show and hide with `onClear`, because that would change the
	 * height of the content.
	 *
	 * A new function renders the card again, so use `useCallback`.
	 */
	onClear?: () => void
	/**
	 * The widget. Keep the element stable, because a move never renders it again.
	 *
	 * @remarks
	 * When the widget throws, the tile shows an error state with a retry button, and
	 * `onTileError` receives the error. The error state stays until a press on the
	 * retry button, also when a new element comes. A widget that throws again on
	 * each render of the app therefore cannot loop. In edit mode the content is
	 * inert, so the retry button works only at rest.
	 */
	children?: ReactNode
} & Omit<ComponentProps<'div'>, 'id' | 'title' | 'children'>

/**
 * One tile of a dashboard: a card with a header row and a content box.
 *
 * The tile owns its chrome. It draws the title, the description, the actions,
 * and the drag grip, so a widget inside it needs no dashboard code. In edit mode
 * the tile sets `inert` on the content box. No widget then takes a pointer, a
 * focus, or an assistive-tech read while the user arranges the board.
 *
 * The content box is an inline-size container. A container query or a `cqi`
 * unit in a widget therefore reads the tile, and not the board.
 *
 * A chart keeps its `aspectRatio` in the tile. Its height follows its width,
 * and the content box caps it. Thus a chart gets shorter when the tile narrows,
 * and it never scrolls in a tile of fixed height. In the re-pack, the chart
 * claims the height of its content. The tile then takes the height that the
 * ratio gives the chart, so the chart keeps its ratio at each width. Give a small
 * trend, such as the chart of a KPI, a wide ratio of its own. A chart with
 * `flex-1` in a column also grows into the room that a taller tile gives it.
 *
 * In the re-pack of a narrow board, a tile with `fitContent` takes the height of
 * its content, and the other tiles of its shelf stretch to the same height. A
 * widget can also claim the height of its content: it stamps
 * `data-content-height` on its root. A chart with a ratio claims it, and so does
 * a `Grid` with `maxHeight="fill"` that shows pages, by default of 10 rows. Either way, the
 * document has no scroll region inside a scroll region, and CSS sets the height
 * from the first paint. A tile under `lazy` or `active` keeps the size of its
 * cell, because its content is not there to give a height. In that tile, the
 * claim does nothing, and the page of the `Grid` scrolls in the cell.
 *
 * The header row of the tile draws the controls of its widget when the app
 * names them with `widgetActions`, such as the View data button of a chart and
 * its touch menu button. The widget gives them their state through
 * `useHeaderActions` (`ui/primitives/header`). They show only at rest, and
 * only on a tile with a header row. In edit mode the content is inert, so no
 * tile shows a control of its widget. A widget that gives its controls
 * through `useHeaderActions`, such as a chart, then shows none of its own.
 *
 * In edit mode, a tile that can move shows a grip, named "Move" and the name of
 * the tile. A drag from the grip moves the tile. A press with no drag, or Enter,
 * opens a menu that moves the tile left, right, up, or down, and changes its
 * width or its height by one grid unit (WCAG 2.2 SC 2.5.7). It offers only the
 * steps that change the board. A tile with no header row floats the grip on its
 * start corner.
 *
 * While the tile drags, the whole page shows the grabbing cursor. The hand thus
 * stays closed when the carried tile stops at an edge and the pointer goes on.
 *
 * The tile renders again only when its own cell or its own flags change. A move
 * and a change of size glide. Each tile has its own error boundary and its own
 * Suspense boundary, so a widget that fails or waits affects only its tile.
 * The description and the actions each have a pair of their own.
 *
 * @remarks
 * A tile with a layout entry renders on the server at its saved cell. A tile
 * with no entry takes a new row under the lowest tile, at its `defaultSize` and
 * in markup order. The board reads its children to place each tile on the
 * server, so put each tile in the children of the board, also inside a
 * Fragment, or in a `DashboardTiles`. A tile that a component renders takes its
 * place only when it mounts, and in development it logs an error.
 *
 * The header row stays in the flow above the content at each size, so a small
 * tile, such as a sparkline or a KPI, always shows its title.
 *
 * At rest, a truncated title shows its full text in a tooltip on hover.
 *
 * The native props and the `ref` go to the root `<div>` of the tile. The paint
 * of the cell goes over a consumer `style`, because it places the tile.
 * @example
 * ```tsx
 * <DashboardTile id="revenue" title="Revenue" ratio={16 / 9} actions={<Badge>Live</Badge>}>
 *   <BarChart aria-label="Revenue by month" data={rows} series={series} />
 * </DashboardTile>
 * ```
 */
export function DashboardTile(props: DashboardTileProps) {
	const {
		id,
		title,
		description,
		hint,
		actions,
		widgetActions,
		ratio,
		minWidth = DEFAULT_MIN_WIDTH,
		fitContent = false,
		defaultSize,
		minSize,
		maxSize,
		mount = 'always',
		fallback,
		onRemove,
		onDuplicate,
		expandable = false,
		onClear,
		className,
		style,
		ref,
		children,
		...rest
	} = props

	const label = title ?? id

	const cell = useDashboardTileCell(id, { ratio, minWidth, label, defaultSize, minSize, maxSize })

	const editable = useDashboardStore(selectEditable)

	const projected = useDashboardStore(selectProjected)

	const stacked = useDashboardStore(selectStacked)

	const resizing = useDashboardStore(
		useCallback(
			(_: DashboardView, state: DashboardState) =>
				state.gesture?.kind === 'resize' && state.gesture.id === id,
			[id],
		),
	)

	const movable = editable && cell !== undefined && !cell.static

	const drag = useDashboardTileDrag(id, cell, movable)

	const { node, setNodeRef } = drag

	const setRef = useComposedRefs(setNodeRef, ref)

	const [focusedEdge, setFocusedEdge] = useState<DashboardResizeEdge | null>(null)

	// A step of a keyboard lift or of a focused splitter snaps, so the scroll that
	// follows it reads the new cell.
	const stepping = drag.lifted || (focusedEdge !== null && !resizing)

	useDashboardFlip(node, {
		cell,
		carried: drag.carried,
		snap: projected || stepping,
		stacked,
	})

	const { reportError } = useDashboardActions()

	const handleError = useCallback((error: unknown) => reportError(id, error), [reportError, id])

	const titleId = useId()

	// Held, so a fresh placeholder element never renders the memoized card again.
	const placeholder = useMemo(() => fallback ?? <Placeholder className="size-full" />, [fallback])

	if (cell === undefined) return null

	const carried = drag.carried

	// The re-pack paints shelves, and the saved layout paints the grid area of the cell.
	const paint = projected ? shelfPaint(cell) : { gridArea: gridArea(cell) }

	return (
		<div
			{...rest}
			ref={setRef}
			data-slot="dashboard-tile"
			data-tile-id={id}
			// The paint of the cell places the tile, so it goes over a consumer style.
			style={{
				...style,
				...paint,
				// The canvas publishes the gutter, and the tile insets half of it on each side.
				padding: 'calc(var(--dashboard-gap) / 2)',
				transform: carried ? `translate3d(${carried.x}px, ${carried.y}px, 0)` : undefined,
			}}
			className={cn(
				k({
					height: tileHeight(mount, fitContent),
					lifted: drag.dragging || resizing,
				}).tile,
				className,
			)}
		>
			<DashboardTileCard
				id={id}
				label={label}
				titleId={titleId}
				title={title}
				description={description}
				hint={hint}
				actions={actions}
				widgetActions={widgetActions}
				hasHeader={hasHeaderRow(props)}
				editable={editable}
				movable={movable}
				dragging={drag.dragging}
				grip={drag.grip}
				mount={mount}
				fallback={placeholder}
				onError={handleError}
				onRemove={onRemove}
				onDuplicate={onDuplicate}
				expandable={expandable}
				onClear={onClear}
				shell={node}
			>
				{children}
			</DashboardTileCard>

			{/* A tile in the re-pack has no span of its own to resize. */}
			{movable && !projected && (
				<DashboardTileEdges
					id={id}
					cell={cell}
					label={label}
					freeHeight={usableRatio(ratio) === undefined}
					resizing={resizing}
					focusedEdge={focusedEdge}
					onFocusEdge={setFocusedEdge}
				/>
			)}
		</div>
	)
}
