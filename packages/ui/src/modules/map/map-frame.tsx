'use client'

import type { CSSProperties, ComponentProps, MouseEvent, ReactNode, Ref, RefObject } from 'react'
import { useDeferredValue } from 'react'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { usePlotMenu } from '../../plot/context'
import { legendAside } from '../../plot/legend/schema'
import { PlotBox } from '../../plot/plot-box'
import { k } from '../../recipes/kata/map'
import { noop } from '../../utilities/noop'
import { useMapZoomView } from './context'
import type { MapOverlayTarget } from './engine/map-hover/target'
import type { MapLegendRail } from './engine/map-legend/plan'
import type { MapLegendPlacement, MapZoomControlsPlacement } from './engine/types'
import { MapHoverProvider } from './map-hover-provider'
import { MapZoomControls } from './map-zoom-controls'
import { MapZoomOverview } from './map-zoom-overview'
import { MapZoomProvider } from './map-zoom-provider'
import type { MapKeyboardOptions } from './use-map-keyboard'
import { useMapKeyboard } from './use-map-keyboard'
import type { MapFrameShape } from './use-map-shape'
import { useMapTouchTap } from './use-map-touch-tap'
import type { MapZoomParams } from './use-map-zoom'

/**
 * Props for {@link MapFrame}: the assembled parts laid out around the plot. The
 * root `<div>` takes the rest, which are the native props of {@link MapPlat}.
 *
 * @internal
 */
type MapFrameProps = Omit<ComponentProps<'div'>, 'ref' | 'children'> & {
	legendNode: ReactNode
	legendPlacement: MapLegendPlacement
	/**
	 * The legend that shows at a side: a switchboard `panel`, a range `bar`, or
	 * `null` for none. It gives the width of the rail of {@link k.legend.rail}.
	 */
	rail: MapLegendRail | null
	plotRegion: ReactNode
	/** The plot region element; the hover provider re-resolves settled scroll pointers within it. */
	plotRef: RefObject<HTMLDivElement | null>
	/** The frame's outer box; its measured width drives the range bar's tier-aware placement. */
	containerRef: Ref<HTMLDivElement>
	/** What the view transform needs; the provider mounts around the plot alone. */
	zoom: MapZoomParams
	/** Whether the pointer can drive the readout or the pointed emphasis; gates the hover provider's scroll listener. */
	hover: boolean
	/** Whether the region paths take the pointer; the hover provider's scroll-settle gate. */
	regionsTracked: boolean
	/** Whether a region's category is matched and shown; the hover provider's pointed-emphasis gate. */
	regionActive: (index: number) => boolean
	/** The ids of the marks that an overlay target names; the hover provider lights them. */
	targetMarks: (target: MapOverlayTarget) => readonly string[]
	/** The legend id under emphasis; the hover provider hands it to the marks. */
	emphasis: string | null
	/** Warms the region the pointer settles on; the hover provider holds the dwell. */
	preloadRegion: ((index: number) => void) | undefined
	table: ReactNode
	width: number | undefined
	/** Free-form (`aspectRatio={false}`) sizing: the frame fills its container's height. */
	fill: boolean
}

/**
 * The frame shell, as plain HTML: the plot and the legend under the hover
 * provider, and the table after them.
 *
 * @internal
 */
export function MapFrame({
	legendNode,
	legendPlacement,
	rail,
	plotRegion,
	plotRef,
	containerRef,
	zoom,
	hover,
	regionsTracked,
	regionActive,
	targetMarks,
	emphasis,
	preloadRegion,
	table,
	width,
	fill,
	className,
	style,
	...props
}: MapFrameProps) {
	const aside = legendAside(legendPlacement)

	// The plot alone sits under the view transform's provider. The legend answers
	// the toggles and the emphasis, never the view, so keeping it outside is what
	// stops a wheel notch from re-planning it.
	const plot = <MapZoomProvider {...zoom}>{plotRegion}</MapZoomProvider>

	return (
		<div
			data-slot="map"
			{...props}
			ref={containerRef}
			// A query container, so a side legend lays out against the map's own width
			// and not the viewport's: a map in a narrow column stacks its legend on a
			// wide screen too. The floor (`min-w-48`, the rail's own width) stops a
			// squeezed container from shrinking the map to a speck.
			// A free-form fill frame grabs its container's height (`h-full`) so the
			// plot region has a real height to grow into; every other mode reserves
			// height from the plot's own width and needs none.
			className={cn(
				'@container flex min-w-48 flex-col',
				k.frame,
				width === undefined && 'w-full',
				fill && 'h-full',
				className,
			)}
			style={width === undefined ? style : { ...style, width }}
		>
			<MapHoverProvider
				enabled={hover}
				regionsTracked={regionsTracked}
				plotRef={plotRef}
				regionActive={regionActive}
				targetMarks={targetMarks}
				emphasis={emphasis}
				preloadRegion={preloadRegion}
				subject={zoom.subject}
			>
				{/* One wrapper in both layouts, so the plot keeps its place in the tree
				    when the legend moves between a side and a band. A drill-down that
				    drops a side legend then keeps the plot mounted, and a plot that holds
				    focus keeps it.

				    A side legend and the plot sit side by side once the map's own box
				    reaches `@lg` (32rem). That leaves the plot at least 19rem beside
				    the 12rem rail of a panel. Below it they stack in a flex column,
				    with the legend always under the map. `k.legend.rail` tells why
				    that column is not a grid. The legend follows the plot in the DOM
				    on each side: the grid of `k.legend.rail` gives it its side, and
				    the side is physical, so a left legend stays left in a
				    right-to-left page.

				    The rail of a panel is a fixed column of that grid. The plot
				    therefore has its final box before the panel is in the DOM, which
				    is the case while the browser parses the SVG of the plot. A range
				    bar has the width of its labels, so the plot gets its final width
				    only when the browser parses the bar.

				    The band stretches each child to the width of its column, because
				    the plot reserves its height from its own width. A band legend
				    needs no box of its own (`contents`), so the legend and plot lay
				    out in the frame's column. */}
				<div className={aside ? sideBand(legendPlacement, rail) : 'contents'}>
					{legendPlacement === 'top' && legendNode}

					{plot}

					{(aside || legendPlacement === 'bottom') && legendNode}
				</div>
			</MapHoverProvider>

			<MapDeferredTable table={table} />
		</div>
	)
}

/**
 * The classes of the band of the plot and a side legend: the grid of
 * {@link k.legend.rail}. With no legend at the side, the plot has the one
 * column.
 *
 * @internal
 */
function sideBand(placement: MapLegendPlacement, rail: MapLegendRail | null): string {
	if (rail === null) return cn('grid grid-cols-1', k.frame)

	return cn(
		k.legend.rail.band,
		'@lg:items-center',
		k.frame,
		k.legend.rail[rail],
		k.legend.rail[placement === 'left' ? 'left' : 'right'],
	)
}

/**
 * The table of the map, one low-priority commit behind the plat.
 *
 * The visually-hidden table renders one row per region (thousands on a county
 * atlas) and none of it is mount-critical. It is deferred off the urgent render
 * the way the chart frame defers its data table, so the geography commits first
 * and the table hydrates a low-priority beat behind. The `null` initial value
 * holds the table out of the first commit. Parity is unchanged: the table
 * always converges on the current readout.
 *
 * The deferral is in this child, not in the plat. The component that holds a
 * deferred value renders again for the low-priority pass. Here that pass renders
 * this child alone, and the plat does not run again for each new table.
 *
 * @internal
 */
function MapDeferredTable({ table }: { table: ReactNode }) {
	return useDeferredValue(table, null)
}

/**
 * The focus ring a navigable plot region carries, with the rounded corner the
 * ring follows. The ring is an inset `::after` of the plot, so the plot must be
 * `relative`. Joined once: it takes no dynamic input, and the region it
 * dresses re-renders for every notch of a zoom gesture.
 *
 * @internal
 */
const PLOT_FOCUS = cn('rounded-sm', ...k.focus)

/** Props for {@link MapPlotRegion}: the measured box holding the SVG and the tooltip. @internal */
type MapPlotRegionProps = Pick<ComponentProps<'div'>, 'aria-label' | 'aria-labelledby'> & {
	shape: MapFrameShape
	aside: boolean
	tooltip: ReactNode
	/** What the keyboard cursor needs; the plat resolves it, this element hosts it. */
	keyboard: Omit<MapKeyboardOptions, 'zoom'>
	children: ReactNode
}

/**
 * The `role="img"` plot box: the aspect-reserved SVG with the tooltip beside it.
 * It owns the keyboard tab stop, because the cursor writes to the hover context
 * this element renders inside. {@link MapPlat} sits above the provider and
 * could not reach it.
 *
 * @internal
 */
export function MapPlotRegion({
	shape: { ref: shapeRef, ...shape },
	aside,
	tooltip,
	keyboard: options,
	children,
	'aria-label': ariaLabel,
	'aria-labelledby': ariaLabelledBy,
}: MapPlotRegionProps) {
	// Read here rather than passed down: this element is inside the provider and
	// the plat is above it, which is the whole point of holding the view state
	// below the plat.
	const zoom = useMapZoomView()

	// The side of the zoom buttons ({@link MapZoomControls}), or `null` for none.
	const controls = zoom?.controls ?? null

	const keyboard = useMapKeyboard({ ...options, zoom: zoom?.cursor ?? null })

	// A touch reads nothing. A tap picks the mark under it, through the keyboard's
	// own pick. See `useMapTouchTap`.
	const touch = useMapTouchTap(options.activate)

	const surface = zoom?.surface

	// The menu of the choropleth around this map, or `null` for any other map.
	const plotMenu = usePlotMenu()

	// The tap runs first and the zoom surface after it, on the same events. A
	// touch click never reaches a region or a mark: the tap already picked.
	const press = {
		onPointerDown: composeEventHandlers(touch.onPointerDown, surface?.onPointerDown ?? noop),
		onPointerMove: composeEventHandlers(touch.onPointerMove, surface?.onPointerMove ?? noop),
		onPointerUp: composeEventHandlers(touch.onPointerUp, surface?.onPointerUp ?? noop),
		onPointerCancel: composeEventHandlers(touch.onPointerCancel, surface?.onPointerCancel ?? noop),
		onTouchEnd: touch.onTouchEnd,
		onClickCapture: composeEventHandlers<MouseEvent<HTMLElement>>((event) => {
			if (touch.fromTouch(event)) event.stopPropagation()
		}, surface?.onClickCapture ?? noop),
	}

	// The buttons sit beside the image, in a gutter of a box that takes the
	// layout of the plot, so they never cover the geography. The image role
	// makes each descendant presentational, so a button inside the plot has no
	// name and no role.
	const zoomControls =
		controls !== null && zoom !== null ? <MapZoomControls zoom={zoom} placement={controls} /> : null

	const plot = (
		<div
			ref={shapeRef}
			data-slot="map-plot"
			// A touch hold here does not open a context menu, except the menu of the
			// choropleth that draws the map.
			data-touch-readout={dataAttr(plotMenu === null)}
			role="img"
			aria-label={ariaLabel}
			aria-labelledby={ariaLabelledBy}
			{...keyboard}
			{...surface}
			{...press}
			// The box measures a real height under `fill`, rather than the zero
			// that its own reserve would feed back. See `plotLayout`.
			className={cn(
				'relative',
				// Without these, a long press starts a text selection that spreads across
				// the whole map and the text around it, and iOS shows its callout menu.
				// The tap to pick does not use selection, so nothing is lost.
				k.touch.readout,
				// The focus ring only rides a region that can take focus; a rounded
				// corner comes with it, so the ring follows the box it rings.
				// Joined at module scope, so each render hands `cn` one string
				// (`PLOT_FOCUS`).
				keyboard && PLOT_FOCUS,
				// A zooming plot claims its own touch gestures: one finger pans and two
				// pinch, so neither reaches the page's scroller. A modifier map makes
				// the same bargain touch that it makes the wheel (one finger scrolls
				// the page, two pan and pinch), so it keeps the browser's scrolling and
				// takes only its pinch, which would otherwise zoom the page over the
				// map. A zoomed view takes one finger too, from the touch events
				// (`useMapZoom`). Every other map leaves touch alone entirely.
				zoom && (zoom.modifier === null ? 'touch-none' : 'touch-pan-x touch-pan-y'),
				zoomControls === null ? plotLayout(aside, shape.fill) : plotFill(shape.fill),
			)}
			// The plot carries the ratio of the geography even inside the box
			// around it and its zoom buttons. The box also holds the gutter, so the
			// ratio of the box is not the ratio of the plot.
			style={plotStyle(shape)}
		>
			{/* PlotBox reserves the box height from its own width, steady before the
			    width is measured and across animation replays. It takes a fixed height
			    instead, or (under `fill`) fills the height its region already holds. */}
			<PlotBox reserve={shape.reserve} height={shape.boxHeight} fill={shape.fill}>
				{children}
			</PlotBox>

			{/* Before the tooltip, so a readout near the corner paints over it. */}
			<MapZoomOverview shape={shape} />

			{tooltip}
		</div>
	)

	if (zoomControls === null || controls === null) return plot

	return (
		<MapZoomBox placement={controls} controls={zoomControls} aside={aside} shape={shape}>
			{plot}
		</MapZoomBox>
	)
}

/** Props for {@link MapZoomBox}: the plot, its zoom buttons, and their side. @internal */
type MapZoomBoxProps = {
	placement: MapZoomControlsPlacement
	controls: ReactNode
	aside: boolean
	shape: Pick<MapFrameShape, 'fill'>
	children: ReactNode
}

/**
 * The box around the plot and its zoom buttons. It takes the layout of the
 * plot in the frame, and puts the buttons in a gutter on the side that
 * `placement` names ({@link k.zoomBox}).
 *
 * @internal
 */
function MapZoomBox({ placement, controls, aside, shape, children }: MapZoomBoxProps) {
	return (
		<div
			data-slot="map-plot-box"
			data-zoom-controls={placement}
			// The flex of the box comes last, so it replaces the grid of a `fill` layout.
			className={cn(plotLayout(aside, shape.fill), k.zoomBox.base, k.zoomBox[placement])}
		>
			{/* The buttons come first only at the top, so the order of the DOM
			    and of the focus follows the order on the screen there. */}
			{placement === 'top' && controls}

			{children}

			{placement !== 'top' && controls}
		</div>
	)
}

/**
 * The classes that place the plot in the frame. Beside a side legend, the plot
 * takes the column of the grid that the rail leaves, and can become narrower
 * than its content (`min-w-0`). A free-form `fill` map instead grows or shrinks
 * into the height that its region holds (a `flex-auto min-h-0` child of the
 * `h-full` frame). The plot box carries them, or the box around the plot and
 * its zoom buttons where those show.
 *
 * @internal
 */
function plotLayout(aside: boolean, fill: boolean): string {
	return cn(aside && 'min-w-0', fill && 'grid min-h-0 flex-auto')
}

/**
 * The classes that fill the box around the plot and its zoom buttons. The plot
 * is the flex item that grows, and the buttons keep their own size. Beside the
 * buttons, the plot stretches to the height of the box. The plot is a grid
 * itself under `fill`, so its content has a definite height.
 *
 * @internal
 */
function plotFill(fill: boolean): string {
	return cn('min-h-0 min-w-0 flex-auto', fill && 'grid')
}

/**
 * The style that places the plot in the frame: under `fill`, the basis of the
 * plot is the ratio of the geography. Thus, in a region of auto height, such as
 * a dashboard tile with `fitContent`, the plot takes the ratio of
 * `aspectRatio="auto"` and not a height of 0. The plot carries it also inside
 * the box around the plot and its zoom buttons, because the box holds the
 * gutter too.
 *
 * @internal
 */
function plotStyle(shape: Pick<MapFrameShape, 'fill' | 'aspect'>): CSSProperties | undefined {
	return shape.fill ? { aspectRatio: shape.aspect } : undefined
}
