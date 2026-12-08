'use client'

import type { PointerEvent } from 'react'
import { useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { useDragCursorHold } from '../../hooks/use-drag-cursor'
import { k } from '../../recipes/kata/map'
import { getOrCompute } from '../../utilities/get-or-compute'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { createPressOwner } from '../../utilities/primary-press'
import { useMapZoomView } from './context'
import { MAP_ZOOM_FIT } from './engine/map-constants'
import type { MapClientBox } from './engine/map-projection/frame'
import { clientToFrame } from './engine/map-projection/frame'
import { invertTransform, transformAttribute } from './engine/map-zoom/transform'
import type { MapZoomControlsPlacement } from './engine/types'
import type { MapFrameShape } from './use-map-shape'
import type { MapZoom } from './use-map-zoom'

/** Props for {@link MapZoomOverview}: the geography to draw, and the side of the zoom buttons. @internal */
type MapZoomOverviewProps = {
	/** The region paths, the transform that carries them onto the drawn frame, and that frame. */
	shape: Pick<MapFrameShape, 'paths' | 'regionFrame' | 'viewWidth' | 'viewHeight'>
	/**
	 * The side of the zoom buttons, or `null` for none. The inset takes the
	 * bottom corner on the left for `left`, and on the right in every other case.
	 */
	controls: MapZoomControlsPlacement | null
}

/**
 * The overview inset of a zoomed map: a thumbnail of the whole geography, with
 * a frame on the part that the view shows. A press on the thumbnail centers
 * the view on the ground under it, and a drag keeps the view under the
 * pointer. It is a single-pointer path to all of the ground of a zoomed map,
 * which WCAG 2.2 SC 2.5.7 requires beside the drag, and it tells the reader
 * where the view is.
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

	if (zoom === null || zoom.transform.k <= MAP_ZOOM_FIT) return null

	// The side is the key, so an inset that changes corners mounts again, and its
	// ref measures the room on the new side. A resize observer reports a change
	// of size, and a change of corners keeps the size.
	const side = props.controls === 'left' ? 'left' : 'right'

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

	// The one pointer that holds the thumbnail. Only it aims the view and ends
	// the press, so a second finger or a resting palm on the inset does neither.
	const [press] = useState(createPressOwner)

	// The box of the thumbnail while a press holds it. It is read once when the
	// press lands: the press moves the view and not the inset, so the box holds
	// for the whole drag, and a move does not force a layout after the transform
	// it just wrote. It is the box of the SVG and not of the inset, because the
	// margin of the inset is not ground. A press on the margin aims at the
	// nearest edge, as the view clamps there.
	const box = useRef<MapClientBox | null>(null)

	const svg = useRef<SVGSVGElement>(null)

	// A press drags the view, so it holds the closed hand on the page, as a pan
	// on the plot does.
	const cursorHold = useDragCursorHold()

	const { transform, cover } = zoom

	// The part of the fitted frame that the view shows. A pan can take the view
	// past an edge of the frame, by the room that the inset covers, and the
	// thumbnail shows only the frame. The view is therefore cut at its edges.
	const start = invertTransform({ x: 0, y: 0 }, transform)

	const end = invertTransform({ x: view.width, y: view.height }, transform)

	const shown = {
		x: Math.max(start.x, 0),
		y: Math.max(start.y, 0),
		width: Math.min(end.x, view.width) - Math.max(start.x, 0),
		height: Math.min(end.y, view.height) - Math.max(start.y, 0),
	}

	function aim(event: PointerEvent<HTMLElement>) {
		if (!press.owns(event) || box.current === null) return

		const at = clientToFrame(
			{ x: event.clientX, y: event.clientY },
			box.current,
			view.width,
			view.height,
		)

		if (at) zoom.cursor.center(at)
	}

	// Each handler stops the event at the inset. The plot under it is the pan
	// surface and the touch tap, and neither must see a press that aims the view.
	function onPointerDown(event: PointerEvent<HTMLElement>) {
		event.stopPropagation()

		if (!press.claim(event)) return

		holdTextSelection(event)

		event.currentTarget.setPointerCapture(event.pointerId)

		box.current = svg.current?.getBoundingClientRect() ?? null

		cursorHold.start()

		aim(event)
	}

	function onPointerMove(event: PointerEvent<HTMLElement>) {
		event.stopPropagation()

		aim(event)
	}

	function onPointerEnd(event: PointerEvent<HTMLElement>) {
		event.stopPropagation()

		if (!press.owns(event)) return

		press.release()

		box.current = null

		cursorHold.end()
	}

	return (
		<div
			ref={cover}
			data-slot="map-zoom-overview"
			aria-hidden="true"
			className={cn(k.overview.base, k.overview[side])}
			onPointerDown={onPointerDown}
			onPointerMove={onPointerMove}
			onPointerUp={onPointerEnd}
			onPointerCancel={onPointerEnd}
			onLostPointerCapture={onPointerEnd}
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
