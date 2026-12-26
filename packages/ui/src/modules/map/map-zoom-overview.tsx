'use client'

import type { PointerEvent } from 'react'
import { useRef } from 'react'
import { cn } from '../../core/cn'
import type { AxisPoint } from '../../primitives/touch/touch-axis-intent'
import { useTouchAxis } from '../../primitives/touch/use-touch-axis'
import { k } from '../../recipes/kata/map'
import { clamp } from '../../utilities/clamp'
import { getOrCompute } from '../../utilities/get-or-compute'
import { useMapZoomView } from './context'
import { MAP_OVERVIEW_LEAST, MAP_ZOOM_FIT } from './engine/map-constants'
import type { MapClientBox } from './engine/map-projection/frame'
import { clientToFrame } from './engine/map-projection/frame'
import { invertTransform, transformAttribute } from './engine/map-zoom/transform'
import type { MapFrameShape } from './use-map-shape'
import type { MapZoom } from './use-map-zoom'

/** Props for {@link MapZoomOverview}: the geography to draw. @internal */
type MapZoomOverviewProps = {
	/** The region paths, the transform that carries them onto the drawn frame, and that frame. */
	shape: Pick<MapFrameShape, 'paths' | 'regionFrame' | 'viewWidth' | 'viewHeight'>
}

/**
 * The overview inset of a zoomed map: a thumbnail of the whole geography, with
 * a frame on the part that the view shows. A press on the thumbnail centers
 * the view on the ground under it, and a drag keeps the view under the
 * pointer. It also tells the reader where the view is.
 *
 * At the default limit, it is a single-pointer path to all of the ground of a
 * zoomed map, which WCAG 2.2 SC 2.5.7 requires beside the drag. At a limit far
 * past the default, one pixel of the thumbnail covers more ground than the view
 * shows. A press then aims only near a place.
 *
 * It shows only while the view is zoomed in. At the fit the whole map is in
 * view, so there is nothing to show and nowhere to go.
 *
 * @remarks The inset is for the pointer alone, so it is `aria-hidden` and takes
 * no focus. The keyboard already pans with the arrow keys, and each step speaks
 * where it lands. It sits in the `role="img"` plot, in a bottom corner: the
 * legend and the zoom buttons are outside the plot, so it covers neither.
 *
 * The inset covers the ground under its corner. It gives its box to the zoom
 * (`MapZoom.cover`), and the pan goes past those edges of the frame by that
 * much. Thus a drag brings any point under the inset into the open. The inset
 * hides while the plot has keyboard focus and no pointer rests on the inset,
 * so a step of the keyboard cursor needs no pan away from it.
 *
 * @internal
 */
export function MapZoomOverview(props: MapZoomOverviewProps) {
	const zoom = useMapZoomView()

	if (zoom === null || !zoom.overview || zoom.transform.k <= MAP_ZOOM_FIT) return null

	// The side is the key, so an inset that changes corners mounts again, and its
	// ref measures the room on the new side. A resize observer reports a change
	// of size, and a change of corners keeps the size. The inset takes the
	// bottom corner on the side of the zoom buttons, or the right where there
	// are none.
	const side = zoom.controls === 'left' ? 'left' : 'right'

	return <MapZoomOverviewInset key={side} shape={props.shape} side={side} zoom={zoom} />
}

/**
 * The inset itself, mounted only while the view is zoomed in. The plat mounts
 * no thumbnail at the fit, so the server and the first paint carry none.
 *
 * @internal
 */
function MapZoomOverviewInset({
	shape: { paths, regionFrame: frame, viewWidth, viewHeight },
	side,
	zoom,
}: Pick<MapZoomOverviewProps, 'shape'> & { side: 'left' | 'right'; zoom: MapZoom }) {
	const view = { width: viewWidth, height: viewHeight }

	// The box of the thumbnail while a press holds it. It is read once when the
	// press lands: the press moves the view and not the inset, so the box holds
	// for the whole drag, and a move does not force a layout after the transform
	// it just wrote. It is the box of the SVG and not of the inset, because the
	// margin of the inset is not ground. A press on the margin aims at the
	// nearest edge, as the view clamps there.
	const box = useRef<MapClientBox | null>(null)

	const svg = useRef<SVGSVGElement>(null)

	const { transform, cover } = zoom

	// The part of the fitted frame that the view shows. A pan can take the view
	// past an edge of the frame, by the room that the inset covers, and the
	// thumbnail shows only the frame. The view is therefore cut at its edges.
	const start = invertTransform({ x: 0, y: 0 }, transform)

	const end = invertTransform({ x: view.width, y: view.height }, transform)

	const x = shownSpan(start.x, end.x, view.width)

	const y = shownSpan(start.y, end.y, view.height)

	const shown = { x: x.from, y: y.from, width: x.length, height: y.length }

	function aim(point: AxisPoint) {
		if (box.current === null) return

		const at = clientToFrame(point, box.current, view.width, view.height)

		if (at) zoom.cursor.center(at)
	}

	// The one press rule: only the pointer that holds the thumbnail aims the
	// view and ends the press, so a second finger or a resting palm on the inset
	// does neither. A press drags the view, so it holds the closed hand on the
	// page, as a pan on the plot does. A canceled press keeps the view where it
	// aimed last.
	const press = useTouchAxis({
		disabled: false,
		cursor: 'grabbing',
		onStart: (point) => {
			box.current = svg.current?.getBoundingClientRect() ?? null

			aim(point)

			return true
		},
		onMove: aim,
		onEnd: () => {
			box.current = null
		},
	})

	// Each handler stops the event at the inset. The plot under it is the pan
	// surface and the touch tap, and neither must see a press that aims the view.
	function stopped(handler: (event: PointerEvent<HTMLElement>) => void) {
		return (event: PointerEvent<HTMLElement>) => {
			event.stopPropagation()

			handler(event)
		}
	}

	return (
		<div
			ref={cover}
			data-slot="map-zoom-overview"
			aria-hidden="true"
			className={cn(k.overview.base, k.overview[side])}
			onPointerDown={stopped(press.onPointerDown)}
			onPointerMove={stopped(press.onPointerMove)}
			onPointerUp={stopped(press.onPointerUp)}
			onPointerCancel={stopped(press.onPointerCancel)}
			onLostPointerCapture={stopped(press.onLostPointerCapture)}
			onClick={(event) => event.stopPropagation()}
		>
			<svg
				ref={svg}
				aria-hidden="true"
				className="block w-full overflow-visible"
				style={{ aspectRatio: `${view.width} / ${view.height}` }}
				viewBox={`0 0 ${view.width} ${view.height}`}
			>
				<path
					d={landPath(paths)}
					transform={frame === null ? undefined : transformAttribute(frame)}
					className={cn(k.overview.land)}
				/>

				{/* The frame less the view, under the even-odd rule: the ground outside
				    the view washes out, and the view stays at full strength. */}
				<path
					d={`M0 0H${view.width}V${view.height}H0Z M${shown.x} ${shown.y}h${shown.width}v${shown.height}h${-shown.width}Z`}
					fillRule="evenodd"
					className={cn(k.overview.scrim)}
				/>

				<rect
					x={shown.x}
					y={shown.y}
					width={shown.width}
					height={shown.height}
					strokeWidth={1.5}
					vectorEffect="non-scaling-stroke"
					className={cn(k.overview.view)}
				/>
			</svg>
		</div>
	)
}

/**
 * The part of one side of the thumbnail that the frame on the view covers, in
 * frame units. The view is cut at the edges of the side. A deep zoom shows so
 * little ground that the true frame is a speck, so the frame stops at a share
 * of the side ({@link MAP_OVERVIEW_LEAST}). It then stands around the middle of
 * the view, and stays inside the side.
 *
 * @internal
 */
function shownSpan(from: number, to: number, side: number): { from: number; length: number } {
	const start = Math.max(from, 0)

	const end = Math.min(to, side)

	const length = Math.max(end - start, side * MAP_OVERVIEW_LEAST)

	return { from: clamp((start + end - length) / 2, 0, side - length), length }
}

/** The silhouettes already joined, by the path array of the plat: one string for each geography. */
const LAND = new WeakMap<readonly (string | null)[], string>()

/**
 * Every region path joined into one, so the thumbnail is one element however
 * many regions the map has. The array of the plat holds its identity across
 * renders, so each geography joins once.
 *
 * @internal
 */
function landPath(paths: readonly (string | null)[]): string {
	return getOrCompute(LAND, paths, () => paths.filter((d) => d !== null).join(''))
}
