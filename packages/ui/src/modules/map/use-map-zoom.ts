'use client'

import type { MouseEvent, PointerEvent, RefCallback, RefObject } from 'react'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { announce } from '../../core/announcer'
import { useAnimationFrame } from '../../hooks/use-animation-frame'
import { useDragCursorHold } from '../../hooks/use-drag-cursor'
import { useReportedChange } from '../../hooks/use-reported-change'
import { useTimeout } from '../../hooks/use-timeout'
import type { IntlShape } from '../../primitives/intl/types'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import { isPrimaryPress } from '../../utilities/primary-press'
import { useMapHoverActions } from './context'
import {
	MAP_PAN_THRESHOLD,
	MAP_PINCH_DETENT,
	MAP_WHEEL_SETTLE_MS,
	MAP_ZOOM_FIT,
} from './engine/map-constants'
import type { MapClientBox } from './engine/map-projection/frame'
import { clientToFrame, frameFit } from './engine/map-projection/frame'
import type { MapZoomKey } from './engine/map-zoom/gesture'
import {
	pointerGap,
	pointerMidpoint,
	wheelDecays,
	wheelPush,
	wheelTravel,
	wheelZoomFactor,
	zoomKeyFactor,
} from './engine/map-zoom/gesture'
import type { MapZoomInput, MapZoomSettings } from './engine/map-zoom/input'
import { mapZoomSettings } from './engine/map-zoom/input'
import type {
	MapPanFrame,
	MapTransform,
	MapViewFrame,
	MapViewRoom,
} from './engine/map-zoom/transform'
import {
	MAP_FIT_TRANSFORM,
	NO_ROOM,
	centerTransform,
	constrainTransform,
	overlayRoom,
	panTransform,
	sameRoom,
	sameTransform,
	showTransform,
	zoomTransform,
} from './engine/map-zoom/transform'
import type { MapPoint2D } from './engine/types'
import { mapMessages, mapZoomMessage } from './map-messages'

/**
 * The pointer bindings that make the plot region a zoom surface. Spread onto the
 * plot region rather than the SVG, so a gesture that leaves the drawn geography
 * mid-drag keeps moving the map.
 *
 * @internal
 */
type MapZoomSurface = {
	onPointerDown: (event: PointerEvent<HTMLElement>) => void
	onPointerMove: (event: PointerEvent<HTMLElement>) => void
	onPointerUp: (event: PointerEvent<HTMLElement>) => void
	onPointerCancel: (event: PointerEvent<HTMLElement>) => void
	onPointerLeave: (event: PointerEvent<HTMLElement>) => void
	onLostPointerCapture: (event: PointerEvent<HTMLElement>) => void
	onClickCapture: (event: MouseEvent<HTMLElement>) => void
}

/** What the keyboard cursor reads and drives on a zooming map. @internal */
export type MapZoomCursor = {
	/** The live transform, so the cursor anchors its readout where the map draws its stop. */
	transform: MapTransform
	/** Steps the scale about the frame's center, and returns where the view landed. */
	stepZoom: (factor: number) => MapTransform
	/** Returns the view to the fit. */
	fit: () => void
	/**
	 * Pans so a frame point draws inside the frame, `inset` clear of every edge,
	 * and returns where the view landed. The caller anchors through the result
	 * rather than waiting a render for it. The margin is the cursor's own, since
	 * the rule it serves is the cursor's.
	 */
	show: (at: MapPoint2D, inset: number) => MapTransform
	/**
	 * Pans so a point of the fitted geography draws at the center of the frame,
	 * at the current scale. The overview inset aims the view through it.
	 */
	center: (at: MapPoint2D) => void
}

/**
 * Steps or resets the zoom for a zoom key or a zoom button, and speaks the
 * result. The scale change shows only on the `aria-hidden` plot. A step speaks
 * the new scale as a percent of the fit, and a reset speaks "Zoom reset". The
 * zoom keys and the zoom buttons speak the same lines.
 *
 * @internal
 */
export function zoomByKey(intl: IntlShape, cursor: MapZoomCursor, scale: MapZoomKey): void {
	if (scale === 'fit') {
		cursor.fit()

		announce(intl.formatMessage(mapMessages.zoomReset))

		return
	}

	const { k } = cursor.stepZoom(zoomKeyFactor(scale))

	announce(intl.formatMessage(mapZoomMessage, { scale: k / MAP_ZOOM_FIT }))
}

/**
 * What {@link useMapZoom} resolves, or `null` on a map that does not zoom: one
 * encoding of that bit, which every consumer tests the same way.
 *
 * @internal
 */
export type MapZoom = {
	/** The view transform the zoom layer draws through. */
	transform: MapTransform
	/** Frame units per device pixel: `1 / k`, the marks' one reading of the zoom. */
	unitsPerPixel: number
	/**
	 * Whether a view gesture is in flight: a pan, a pinch, or a wheel that has
	 * not settled. The layer stops answering the pointer while one is, so the
	 * marks traveling under a held pointer raise no readout and fire no
	 * crossing.
	 */
	gesturing: boolean
	/** The key that arms the wheel, or `null` where a plain wheel zooms. */
	modifier: MapZoomSettings['modifier']
	/** The ceiling of the scale, so a zoom-in control can tell that it is at the end. */
	max: number
	surface: MapZoomSurface
	cursor: MapZoomCursor
	/**
	 * The ref of the overlay that covers a corner of a zoomed view: the overview
	 * inset. The pan goes past the edges of the frame by the ground that it
	 * covers, so a drag can bring that ground into the open.
	 */
	cover: RefCallback<HTMLElement>
}

/** What {@link useMapZoom} needs from the plat. @internal */
export type MapZoomOptions = {
	/** The public prop, in any of its forms. */
	zoom: MapZoomInput | undefined
	/** The active viewBox frame, which the pan constraint is measured against. */
	view: MapViewFrame
	/** The plot's SVG, whose box converts a pointer's viewport position to frame units. */
	svgRef: RefObject<SVGSVGElement | null>
	/**
	 * What the view frames. A new geography fits itself, so the view returns to
	 * that fit rather than holding a transform made against the last one.
	 */
	subject: unknown
	/** Reports the committed transform, on every change. */
	onViewChange?: (view: MapTransform) => void
}

/**
 * A press in flight: where it landed, the travel past which it is a pan, and
 * whether it has traveled that far.
 */
type MapPress = {
	from: MapPoint2D
	threshold: number
	moved: boolean
}

/**
 * The travel past which a press of this kind is a pan. A touch picks from its
 * lift while it travels no more than {@link TOUCH_TAP_THRESHOLD}, so a touch pans only
 * past that same travel: a press is a tap or a pan, never both. A mouse or a pen
 * picks through its click, which a pan swallows, so it pans at
 * {@link MAP_PAN_THRESHOLD}.
 */
function panThreshold(pointerType: string): number {
	return pointerType === 'touch' ? TOUCH_TAP_THRESHOLD : MAP_PAN_THRESHOLD
}

/** A wheel stream in flight: what it last pushed, and whether it has been seen running down. */
type MapWheelStream = {
	push: number
	/**
	 * Whether one push has already come in smaller than the one before it. It is
	 * the only sign a wheel gives that a device is coasting rather than being
	 * turned. Until it does, the map claims no tail off the stream.
	 */
	coasting: boolean
}

/**
 * Zoom and pan over the fitted geography, as a transform rather than a refit.
 * The projection places the geography once and this moves what it placed. A
 * gesture therefore costs one attribute write, where a refit would reproject
 * every region path. The transform scales the strokes too. Each mark keeps its
 * device-pixel size because it multiplies its sizes by the `unitsPerPixel` that
 * the plat publishes.
 *
 * Wheel, drag, and pinch drive it. The wheel rides a non-passive listener on the
 * SVG, because React registers `onWheel` passively and a passive handler cannot
 * take the gesture from the page. With no modifier, it takes the gesture only
 * where the transform moves. A scroll at the fit (or past the ceiling) then
 * goes to the page, so the map does not trap the reader. A wheel with the
 * modifier key held is aimed at the map, so the map takes it in all cases.
 *
 * A drag pans once it passes its threshold ({@link panThreshold}). The click that follows
 * goes nowhere, and a touch that pans is no tap, so a pan across a clickable map
 * never reports a pick. Two pointers pinch about their own midpoint. On a
 * modifier map, one finger pans only a view that is zoomed in when the finger
 * lands (see {@link claimTouch}).
 *
 * The transform is derived against the live frame on every render, not only when
 * a gesture writes it. A resize changes the pan limits, and re-constraining here
 * keeps the view inside them without an effect chasing the box.
 *
 * @remarks Hosted by {@link MapZoomProvider}, below the plat and around the plot
 * alone, for the reason {@link MapHoverProvider} is. A gesture writes on every
 * wheel notch and every tracked pointer move. Held any higher, each of those
 * would re-render the plat and re-plan its legend.
 *
 * @internal
 */
export function useMapZoom({
	zoom,
	view,
	svgRef,
	subject,
	onViewChange,
}: MapZoomOptions): MapZoom | null {
	// The subject rides with the transform rather than beside it, so a geography
	// swap and the view it invalidates land in one write, and the reset happens
	// during render, before the stale transform can paint. Gated on the zoom below,
	// so a map that does not zoom never takes the extra render-phase pass. Declared
	// above the settings read, so that call cannot widen the setter's range.
	const [held, setHeld] = useState({ subject, transform: MAP_FIT_TRANSFORM })

	const settings = mapZoomSettings(zoom)

	const max = settings?.max ?? 0

	// The key that arms the wheel. It is `null` for a map that does not zoom, and
	// for a map that takes each wheel outright.
	const modifier = settings?.modifier ?? null

	if (settings !== null && held.subject !== subject) {
		setHeld({ subject, transform: MAP_FIT_TRANSFORM })
	}

	// The ground that the overview inset covers, measured while it shows. The
	// pan limits read it from the frame (`constrainTransform`).
	const [room, cover] = useOverlayRoom(svgRef, view)

	const transform =
		settings === null
			? MAP_FIT_TRANSFORM
			: constrainTransform(held.transform, { ...view, room }, max)

	/*
	 * One report for each committed transform.
	 *
	 * The wheel, the drag, the pinch, the keyboard steps, and the refit that
	 * follows a new geography all write `held`. The value the map draws is the
	 * constrained read above, so the report watches that, not any one gesture.
	 * Compared by value, because `constrainTransform` mints a fresh object each
	 * render and a settled view must not report per notch.
	 */
	useReportedChange(transform, onViewChange, sameTransform)

	const [gesturing, setGesturing] = useState(false)

	// The gesture handlers read the view through this rather than through their
	// own closure: a pointer sequence outlives the render it began on, and two
	// events can land before React renders.
	const live = useRef<{ transform: MapTransform; view: MapPanFrame; max: number }>({
		transform,
		view: { ...view, room },
		max,
	})

	// Synced in a layout effect, ahead of the effects below and of any event. Only
	// events read it, and the keyboard cursor drives the view from a keypress, so
	// no reader runs between the render and this write.
	useLayoutEffect(() => {
		live.current = { transform, view: { ...view, room }, max }
	}, [transform, view, room, max])

	// A plain function, as each gesture handler below is. No dependency array
	// names one of them: the native listeners read their handlers through an
	// effect event, and the pointer handlers land on a new object each render.
	function commit(next: MapTransform): MapTransform {
		// The live view takes the write at once, not on the next render. A phone
		// reports each finger of a pinch as its own move, and both moves can land
		// before React renders. The second move then builds on the first, where a
		// read of the last render would drop the first move.
		live.current = { ...live.current, transform: next }

		setHeld((prev) =>
			sameTransform(prev.transform, next) ? prev : { subject: prev.subject, transform: next },
		)

		return next
	}

	// The pointers down on the surface, in viewport coordinates: one is a pan,
	// two are a pinch. Held on a ref because a gesture writes on every move and
	// none of it belongs in a render. On a modifier map a touch contact lands here
	// from the touch events instead (see {@link useMapTouchPinch}).
	const pointers = useRef(new Map<number, MapPoint2D>())

	// The kind of pointer that started the pointer gesture, or `null`. A pointer of
	// another kind does not join the gesture: while a pen pans, the touch of a palm is
	// a primary press too.
	const holder = useRef<string | null>(null)

	// A pinch holds the readout until the gesture settles. See {@link MapHoverActions.hold}.
	const { hold: holdReadout } = useMapHoverActions()

	// Whether a modifier map holds the touch sequence in flight. A sequence that
	// starts on a zoomed view sets it from the first finger, so one finger pans the
	// view and not the page. Two fingers set it at any scale. It stays set until
	// every finger lifts. A finger left down after a pinch therefore pans the map
	// and cannot scroll the page out from under it.
	const touchHeld = useRef(false)

	const press = useRef<MapPress | null>(null)

	/** The pinch's last measured spread, so a move reads the factor it asks for. */
	const spread = useRef<number | null>(null)

	/**
	 * The pinch's last midpoint, in frame units, so a move reads how far the pair
	 * traveled over the ground. See {@link pinch} for why it is not a viewport point.
	 */
	const midpoint = useRef<MapPoint2D | null>(null)

	/**
	 * The scale that the pinch asks for while the view rests at the fit. The view
	 * leaves the fit only when this passes {@link MAP_PINCH_DETENT}. Off the fit,
	 * the pinch scales the view itself, and this is not read.
	 */
	const pinchAsked = useRef(MAP_ZOOM_FIT)

	/**
	 * The frame that applies the pinch. Both fingers
	 * move in one frame, so the pinch applies once per frame and not once per
	 * finger. That halves the renders, and the marks regroup at each new scale.
	 */
	const pinchFrame = useAnimationFrame()

	/** Whether the gesture just ended moved the view, so the click it produced is swallowed. */
	const panned = useRef(false)

	// A pan or a pinch holds the closed hand on the page, over the regions and the
	// marks that carry a pointer cursor of their own.
	const cursorHold = useDragCursorHold()

	// A wheel reports no end, so the gesture's is read from a gap: each notch
	// re-arms this, and the marks answer the pointer again once it fires. A
	// pointer gesture ends on its own release, and either can be live while the
	// other settles, so both check the other before letting the drawing go.
	const wheelSettle = useTimeout()

	// The live wheel stream, or `null` between streams. A trackpad keeps sending
	// after the fingers leave, so a stream outlives the key that armed it, and the
	// listener reads this to tell that tail from a wheel a hand is still turning.
	// Only a modifier map ever reads it (an armed-outright wheel has no key to
	// let go of), but it is written on every claim either way, since the hold
	// below is what writes it and the hold is the gesture's, not the key's.
	const wheelStream = useRef<MapWheelStream | null>(null)

	function settleGesture() {
		if (pointers.current.size > 0 || wheelSettle.pending()) return

		setGesturing(false)

		holdReadout(false)
	}

	// Claims one wheel event for the map: what it pushed, whether the stream it
	// belongs to is running down, and the window that outlives it. All of it is set
	// together and cleared together, so the stream can never stand past the settle
	// that was meant to end it. A key held says nothing about the device, so an
	// armed notch always leaves the stream unproven; only a tail claims otherwise.
	function holdGesture(push: number, coasting: boolean) {
		setGesturing(true)

		// The map scales away under a still pointer, so the readout of the shape
		// it sat on goes, as it does for a pinch. A browser can fire a leave when
		// the layer stops taking the pointer, but this does not wait on one.
		holdReadout(true)

		wheelStream.current = { push, coasting }

		wheelSettle.set(() => {
			wheelStream.current = null

			settleGesture()
		}, MAP_WHEEL_SETTLE_MS)
	}

	// The SVG's box, read once when the gesture starts and held until a scroll
	// moves it. Reading it per move would force a layout pass over the whole
	// region tree on every tracked pointer event, since the move before it just
	// wrote the layer's transform: the same second-read hazard `use-map-keyboard`
	// documents.
	const gestureBox = useRef<MapClientBox | null>(null)

	// A scroll moves the box, and the next read takes it afresh. A modifier map
	// leaves the page its touch scrolling, and a scroll that the first finger of
	// a pinch started cannot be canceled. iOS keeps that scroll going under the
	// pinch. Without a fresh box, the pinch measures the fingers against where
	// the map stood before the page moved.
	const zooms = settings !== null

	useEffect(() => {
		if (!zooms) return

		const onScroll = () => {
			gestureBox.current = null
		}

		window.addEventListener('scroll', onScroll, { capture: true, passive: true })

		return () => window.removeEventListener('scroll', onScroll, { capture: true })
	}, [zooms])

	/**
	 * Drops every gesture under way and lets the readout go. A zoom that turns off
	 * takes the surface's handlers and the touch listener with it. The lift of a
	 * pointer down at that moment therefore never reaches {@link release}, and
	 * without this the readout stays held until zoom turns on again.
	 */
	const endGesture = useEffectEvent(() => {
		pinchFrame.clear()

		pointers.current.clear()

		press.current = null

		holder.current = null

		spread.current = null

		midpoint.current = null

		touchHeld.current = false

		gestureBox.current = null

		cursorHold.end()

		setGesturing(false)

		holdReadout(false)
	})

	useEffect(() => {
		if (!zooms) return

		return () => endGesture()
	}, [zooms])

	// The SVG mounts when the frame has an area, so the native listeners below
	// bind on that beat. They read the frame's size off `live`, so a resize does
	// not bind them again.
	const framed = view.width > 0 && view.height > 0

	useWheelZoom(zooms, framed, modifier, svgRef, commit, holdGesture, live, wheelStream)

	// A modifier map reads its touch contacts off the touch events, not the
	// pointer events. The first finger of a pinch that lands a moment early starts
	// the page's scroll, and the browser then cancels that pointer and sends no
	// pointer event for the second finger at all. The touch events still arrive.
	const touchDriven = zooms && modifier !== null

	/**
	 * Moves the view by what two pointers did: the midpoint's travel pans, and the
	 * change in their spread scales about where the midpoint now sits. Both halves
	 * matter. A two-finger drag at a constant spread is a pan. On a map that
	 * leaves one-finger touch to the page, it is the only pan touch has.
	 *
	 * The travel is read in frame units, each end against the box where the map
	 * stood at that moment. A page that scrolls under the pair carries the map
	 * with the fingers, so the pan must not move the map a second time. A travel
	 * read in viewport pixels did, and the ground slid out from under the pinch.
	 */
	function pinch(first: MapPoint2D, second: MapPoint2D) {
		const { transform: from, view: frame, max: limit } = live.current

		const gap = pointerGap(first, second)

		const focus = pairFocus(first, second)

		const prevGap = spread.current

		const prevFocus = midpoint.current

		spread.current = gap

		midpoint.current = focus

		if (prevGap === null || prevGap === 0 || prevFocus === null || focus === null) return

		panned.current = true

		setGesturing(true)

		// Panned first, then scaled about where the midpoint now sits, so the ground
		// under the fingers stays under them however the pair moves and spreads.
		const traveled = panTransform(from, focus.x - prevFocus.x, focus.y - prevFocus.y, frame)

		commit(zoomTransform(traveled, focus, detentFactor(from.k, gap / prevGap), frame, limit))
	}

	/**
	 * The factor that the pinch applies, with the detent at the fit. Off the fit,
	 * the view follows the spread, and a pair that closes stops at the fit. At
	 * the fit, the spread adds to the scale that the pinch asks for, and the view
	 * stays until that scale passes {@link MAP_PINCH_DETENT}. Thus the jitter of
	 * a pair that rests near the fit cannot take the view off the fit.
	 */
	function detentFactor(scale: number, factor: number): number {
		if (scale > MAP_ZOOM_FIT) {
			pinchAsked.current = MAP_ZOOM_FIT

			return factor
		}

		const asked = pinchAsked.current * factor

		if (asked >= MAP_PINCH_DETENT) return asked / scale

		pinchAsked.current = Math.max(MAP_ZOOM_FIT, asked)

		return 1
	}

	/** Where the midpoint of two pointers lands in the frame, or `null` with no box to read. */
	function pairFocus(first: MapPoint2D, second: MapPoint2D): MapPoint2D | null {
		const box = measureGesture()

		const { view: frame } = live.current

		return box === null
			? null
			: clientToFrame(pointerMidpoint(first, second), box, frame.width, frame.height)
	}

	/** Applies the pinch to where the first two pointers are now. */
	function applyPinch() {
		const [first, second] = [...pointers.current.values()]

		if (first !== undefined && second !== undefined) pinch(first, second)
	}

	/** Applies a pinch that waits for its frame, now. */
	function flushPinch() {
		if (!pinchFrame.pending()) return

		pinchFrame.clear()

		applyPinch()
	}

	function release(event: PointerEvent<HTMLElement>) {
		if (fromTouch(event)) return

		const next = new Map(pointers.current)

		next.delete(event.pointerId)

		regroup(next, panThreshold(event.pointerType))

		if (next.size === 0) {
			holder.current = null

			gestureBox.current = null

			cursorHold.end()

			settleGesture()
		}

		if (event.currentTarget.hasPointerCapture(event.pointerId)) {
			event.currentTarget.releasePointerCapture(event.pointerId)
		}
	}

	/**
	 * Takes the pointer for the rest of the gesture.
	 *
	 * Held off until the press has become one, rather than taken on contact. A
	 * captured pointer retargets its own `pointerup` to the capturing element,
	 * and the `click` a down/up pair produces is retargeted with it. A plot that
	 * captured on contact would therefore answer every click itself, and no region
	 * or mark would ever see a pick. Once the press is a gesture there is no pick
	 * left to lose. `onClickCapture` swallows the click a pan ends on, and a
	 * second finger is never a click at all.
	 */
	function hold(event: PointerEvent<HTMLElement>) {
		if (event.currentTarget.hasPointerCapture(event.pointerId)) return

		event.currentTarget.setPointerCapture(event.pointerId)

		cursorHold.start()
	}

	/**
	 * Ends the press of a pointer that leaves the surface before the surface
	 * captured it.
	 *
	 * The capture comes only past the threshold (see {@link hold}). A press near
	 * the edge, or a fast drag off it, can therefore leave the plot uncaptured,
	 * and its `pointerup` then lands outside the plot. Without this release, the
	 * pointer stays tracked, and the next move over the plot with no button held
	 * pans the map. A captured pan that crosses the edge keeps its pointer.
	 */
	function onPointerLeave(event: PointerEvent<HTMLElement>) {
		if (!pointers.current.has(event.pointerId)) return

		if (event.currentTarget.hasPointerCapture(event.pointerId)) return

		release(event)
	}

	/**
	 * Ends the gesture when the surface itself loses a pointer.
	 *
	 * The loss of a descendant bubbles here too, and it is not the end of the
	 * gesture. A touch pointer is captured on contact by the region or the mark
	 * under it, and {@link hold} takes it from that element. Read as a release, that
	 * loss dropped the finger one frame into each touch pan and each pinch.
	 */
	function onLostPointerCapture(event: PointerEvent<HTMLElement>) {
		if (event.target === event.currentTarget) release(event)
	}

	/**
	 * The SVG's box, read when the gesture starts and again after a scroll. Every
	 * read of the box goes through here. See {@link gestureBox}.
	 */
	function measureGesture(): MapClientBox | null {
		// Not `??=`, which the React Compiler cannot compile yet.
		if (gestureBox.current === null) {
			gestureBox.current = svgRef.current?.getBoundingClientRect() ?? null
		}

		return gestureBox.current
	}

	/**
	 * Takes the contacts one touch event reports on the plot's SVG, on a modifier
	 * map. Two contacts or more pinch, as two pointers do (see {@link regroup}).
	 * Returns whether the plot still holds a contact.
	 */
	function onTouch(event: TouchEvent): boolean {
		// The touch of a palm while a pen or a mouse holds the map.
		if (holder.current !== null) return false

		const prev = pointers.current

		const contacts = readContacts(event, prev)

		claimTouch(event, prev, contacts)

		if (!regroup(contacts, panThreshold('touch'))) {
			moveContacts(prev, contacts)
		} else if (contacts.size === 0) {
			touchHeld.current = false

			gestureBox.current = null

			settleGesture()
		}

		return contacts.size > 0
	}

	/**
	 * Takes the pointers or the contacts that are down after a change, on the
	 * pointer path and on the touch path alike. Returns whether the pair that
	 * pinches changed.
	 *
	 * A change in the pair applies the travel before it, and measures the new pair
	 * from where it stands. A pointer that lands or lifts after the first two
	 * changes neither the pair nor the pinch. A lone pointer gets a press. One that
	 * lands alone picks until it travels past `threshold`. One that stays down after
	 * a pinch is already a gesture, so it pans from its first move.
	 */
	function regroup(next: Map<number, MapPoint2D>, threshold: number): boolean {
		const prev = pointers.current

		if (pairKey(next) === pairKey(prev)) {
			pointers.current = next

			return false
		}

		flushPinch()

		pointers.current = next

		measurePair()

		const [at] = next.values()

		press.current =
			next.size === 1 && at !== undefined ? { from: at, threshold, moved: prev.size > 1 } : null

		return true
	}

	/**
	 * Moves the view by the travel of the contacts that stayed down. A pair pinches
	 * on the next frame. A lone contact pans, but only where the map holds the
	 * sequence. Elsewhere it is the page's scroll.
	 */
	function moveContacts(prev: Map<number, MapPoint2D>, contacts: Map<number, MapPoint2D>) {
		if (contacts.size > 1) {
			if (!pinchFrame.pending()) pinchFrame.set(applyPinch)

			return
		}

		const [from] = prev.values()

		const [at] = contacts.values()

		if (touchHeld.current && from !== undefined && at !== undefined) drag(from, at)
	}

	/**
	 * Keeps the touch sequence from the page while the map holds it. The map holds
	 * a sequence from its first finger where the view is zoomed in, since a zoomed
	 * view has ground to pan to. At the fit, one finger is the page's scroll. The
	 * map holds any sequence once two contacts are down. The readout holds from
	 * the moment a pair lands.
	 *
	 * A new sequence also clears the last pan's flag. No click follows a touch
	 * gesture, so that flag must not swallow the click after it.
	 */
	function claimTouch(
		event: TouchEvent,
		prev: Map<number, MapPoint2D>,
		contacts: Map<number, MapPoint2D>,
	) {
		if (prev.size === 0 && contacts.size > 0) {
			panned.current = false

			touchHeld.current = live.current.transform.k > MAP_ZOOM_FIT
		}

		if (contacts.size > 1 && prev.size < 2) {
			touchHeld.current = true

			holdReadout(true)
		}

		if (touchHeld.current && event.cancelable) event.preventDefault()
	}

	/** Measures the pinch afresh from the pair the contacts hold now, or clears it. */
	function measurePair() {
		const [first, second] = [...pointers.current.values()]

		if (first === undefined || second === undefined) {
			spread.current = null

			midpoint.current = null

			return
		}

		spread.current = pointerGap(first, second)

		midpoint.current = pairFocus(first, second)

		pinchAsked.current = MAP_ZOOM_FIT
	}

	useMapTouchPinch(touchDriven, framed, svgRef, onTouch)

	/** Whether the pointer handlers leave this event to {@link onTouch}. */
	function fromTouch(event: PointerEvent<HTMLElement>) {
		return touchDriven && event.pointerType === 'touch'
	}

	function onPointerDown(event: PointerEvent<HTMLElement>) {
		if (fromTouch(event)) return

		// A right-click or a macOS Ctrl-click opens the region menu the plat
		// reports for, so only a primary press starts a gesture. A further
		// pointer of the same kind joins the gesture under way, as the second
		// finger of a pinch.
		const joins = pointers.current.size > 0

		const starts = joins
			? event.button === 0 && event.pointerType === holder.current
			: isPrimaryPress(event)

		if (!starts) return

		if (!joins) holder.current = event.pointerType

		// A touch never gets here on a modifier map, so a lone pointer of each kind drags.
		regroup(
			new Map(pointers.current).set(event.pointerId, { x: event.clientX, y: event.clientY }),
			panThreshold(event.pointerType),
		)

		// A second finger settles it: a pinch is under way and no click follows two
		// pointers, so the pair is taken now rather than on the first travel.
		if (pointers.current.size > 1) {
			hold(event)

			holdReadout(true)
		}

		panned.current = false

		measureGesture()
	}

	/** Moves the view by one pointer's travel, once the press has become a pan. */
	function drag(prev: MapPoint2D, at: MapPoint2D) {
		const gesture = press.current

		if (gesture === null) return

		// Under the threshold the press is still a click, so the view holds: a hand
		// that shakes on the way to picking a region must not shift the map out
		// from under the pick.
		if (!gesture.moved) {
			if (pointerGap(gesture.from, at) <= gesture.threshold) return

			gesture.moved = true

			panned.current = true

			setGesturing(true)
		}

		const { transform: from, view: frame } = live.current

		const box = measureGesture()

		const scale = box === null ? undefined : frameFit(box, frame.width, frame.height)?.k

		if (scale === undefined) return

		// The drag is measured in viewport pixels and the view moves in frame
		// units, so the offset converts through the same letterboxing the readout
		// anchors by.
		commit(panTransform(from, (at.x - prev.x) / scale, (at.y - prev.y) / scale, frame))
	}

	function onPointerMove(event: PointerEvent<HTMLElement>) {
		if (fromTouch(event)) return

		const prev = pointers.current.get(event.pointerId)

		if (prev === undefined) return

		const at = { x: event.clientX, y: event.clientY }

		pointers.current.set(event.pointerId, at)

		// One pointer pans, so the common case reads the map's size and never
		// materializes its values; two pinch, and a second finger landing mid-drag
		// takes the gesture over rather than the two fighting for the view.
		if (pointers.current.size < 2) {
			drag(prev, at)

			// Only once the travel has crossed the threshold, which is what turns the
			// press from a pick into a pan (see {@link hold}).
			if (press.current?.moved === true) hold(event)

			return
		}

		hold(event)

		if (!pinchFrame.pending()) pinchFrame.set(applyPinch)
	}

	// A drag ends over whatever region it happens to land on, and the click that
	// follows would report that region as a pick. Swallowed in the capture phase,
	// so it never reaches the region layer's own delegated handler or a mark's.
	function onClickCapture(event: MouseEvent<HTMLElement>) {
		if (!panned.current) return

		panned.current = false

		event.stopPropagation()
	}

	function stepZoom(factor: number) {
		const { transform: from, view: frame, max: limit } = live.current

		return commit(
			zoomTransform(from, { x: frame.width / 2, y: frame.height / 2 }, factor, frame, limit),
		)
	}

	function fit() {
		commit(MAP_FIT_TRANSFORM)
	}

	function show(at: MapPoint2D, inset: number) {
		const { transform: from, view: frame } = live.current

		return commit(showTransform(from, at, frame, inset))
	}

	function center(at: MapPoint2D) {
		const { transform: from, view: frame } = live.current

		commit(centerTransform(from, at, frame))
	}

	if (settings === null) return null

	return {
		transform,
		unitsPerPixel: 1 / transform.k,
		gesturing,
		modifier: settings.modifier,
		max,
		surface: {
			onPointerDown,
			onPointerMove,
			onPointerUp: release,
			onPointerCancel: release,
			onPointerLeave,
			// The authoritative reset: it fires on release, on a browser-claimed
			// gesture, and on the node leaving the tree mid-drag alike. The other two
			// stand beside it because a test environment dispatches neither capture
			// nor its loss: the discipline `useColorDrag` keeps.
			onLostPointerCapture,
			onClickCapture,
		},
		cursor: { transform, stepZoom, fit, show, center },
		cover,
	}
}

/**
 * The room that an overlay covers on the plot, and the ref that measures it:
 * the half of {@link useMapZoom} that reads the overview inset.
 *
 * The ref measures the overlay against the plot SVG while the overlay is in
 * the tree, and again when either box changes size. The observer reports
 * after layout, so the measure forces no layout of its own. The overlay leaves
 * the tree at the fit, where the room counts for nothing, and the room clears
 * with it.
 *
 * @internal
 */
function useOverlayRoom(
	svgRef: RefObject<SVGSVGElement | null>,
	view: MapViewFrame,
): [MapViewRoom, RefCallback<HTMLElement>] {
	const [room, setRoom] = useState(NO_ROOM)

	// The observer outlives the render that bound it, so it reads the frame here.
	const frame = useRef(view)

	useLayoutEffect(() => {
		frame.current = view
	}, [view])

	const cover = useCallback(
		(node: HTMLElement | null) => {
			const svg = svgRef.current

			if (node === null || svg === null) return

			const observer = new ResizeObserver(() => {
				const next = overlayRoom(
					node.getBoundingClientRect(),
					svg.getBoundingClientRect(),
					frame.current,
				)

				setRoom((prev) => (sameRoom(prev, next) ? prev : next))
			})

			observer.observe(node)

			observer.observe(svg)

			return () => {
				observer.disconnect()

				setRoom(NO_ROOM)
			}
		},
		[svgRef],
	)

	return [room, cover]
}

/**
 * Binds the wheel as a native non-passive listener on the plot's SVG. React
 * registers `onWheel` passively at the root, so a React handler could never call
 * `preventDefault` and the page would scroll out from under every zoom.
 *
 * A modifier map holds the stream it takes until the stream itself ends, rather
 * than until the key is let go. {@link takeWheelTail} answers that.
 *
 * The same effect cancels the pinch events that WebKit sends for a two-finger
 * gesture. Safari zooms the page from these events, and a canceled one zooms
 * nothing. The plot's `touch-action` already asks the browser to keep its pinch
 * off the map. This holds the page still under the map's own pinch where Safari
 * does not honor that request. Other engines send none of these events.
 *
 * The listener reads its handler through an effect event, as
 * {@link useMapTouchPinch} does. The handler reads the view off `live`. Thus the
 * listener binds once while the frame has an area, not once per gesture or per
 * resize, and no function that it calls needs a memo.
 *
 * @internal
 */
function useWheelZoom(
	enabled: boolean,
	framed: boolean,
	modifier: MapZoomSettings['modifier'],
	svgRef: RefObject<SVGSVGElement | null>,
	commit: (next: MapTransform) => void,
	hold: (push: number, coasting: boolean) => void,
	live: RefObject<{ transform: MapTransform; view: MapPanFrame; max: number }>,
	stream: RefObject<MapWheelStream | null>,
) {
	const onWheel = useEffectEvent((event: WheelEvent, svg: SVGSVGElement) => {
		const armed = modifier === 'shift' && event.shiftKey

		const push = wheelPush(event.deltaY, event.deltaX)

		// A modifier map hands every plain wheel back to the page untouched: that
		// is the whole bargain the key buys. What the key already armed is not a
		// plain wheel, though, so the tail of that stream goes to `takeWheelTail`
		// rather than to the page.
		if (modifier === 'shift' && !armed) {
			takeWheelTail(event, push, stream, hold)

			return
		}

		const { transform: from, view: frame, max } = live.current

		// Read fresh per event, unlike a pointer gesture's: a wheel has no press
		// to measure at, and the page can scroll between two of them.
		const focus = clientToFrame(
			{ x: event.clientX, y: event.clientY },
			svg.getBoundingClientRect(),
			frame.width,
			frame.height,
		)

		if (focus === null) return

		const travel = wheelTravel(event.deltaY, event.deltaX, armed)

		const next = zoomTransform(from, focus, wheelZoomFactor(travel, event.deltaMode), frame, max)

		// Without a modifier the map takes the gesture only where it can use it:
		// at the fit and at the ceiling nothing moves, so the wheel stays the
		// page's and a reader is never held on the map. Holding the key says the
		// opposite (the reader aimed this at the map), so it is taken either
		// way, and a shift-wheel never scrolls the page sideways under them.
		if (modifier === null && sameTransform(next, from)) return

		event.preventDefault()

		hold(push, false)

		commit(next)
	})

	useEffect(() => {
		const svg = svgRef.current

		// The SVG mounts when the frame gets an area, so `framed` is what re-runs
		// this effect onto the live node. A frame with no area draws nothing to zoom.
		if (!enabled || !framed || svg === null) return

		const listener = (event: WheelEvent) => onWheel(event, svg)

		const cancel = (event: Event) => event.preventDefault()

		svg.addEventListener('wheel', listener, { passive: false })

		for (const type of GESTURE_EVENTS) svg.addEventListener(type, cancel, { passive: false })

		return () => {
			svg.removeEventListener('wheel', listener)

			for (const type of GESTURE_EVENTS) svg.removeEventListener(type, cancel)
		}
	}, [enabled, framed, svgRef])
}

/**
 * Binds the touch events that drive a modifier map's pinch, as native
 * non-passive listeners on the plot's SVG.
 *
 * A modifier map leaves the page its touch scrolling (`pan-x pan-y`), so one
 * finger scrolls past the map. Two fingers pan and pinch it. The pointer events
 * cannot carry that. Two fingers seldom land at one instant, and the first one
 * can start the page's scroll before the second lands. The browser then cancels
 * that pointer and sends no pointer event for the second.
 *
 * The touch events keep arriving through all of it, so they carry the pinch.
 * The handler cancels them while two fingers hold the map, and the browser then
 * neither scrolls nor zooms the page under the pinch. A scroll already under way
 * cannot be canceled, and the pinch reads a fresh box for it. The listeners are
 * native because React registers the touch events passively, and a passive
 * handler cannot cancel one.
 *
 * Each contact's own target also gets the listeners, until the plot's last
 * contact lifts. A touch event goes to the node that the touch landed on, even
 * after that node leaves the tree. A detached node passes nothing up to the SVG.
 * A zoom out merges the dots, and the hit circle under a finger can unmount
 * mid-pinch. Without a listener of its own, that finger stops moving the map.
 *
 * A map that claims touch outright (`touch-none`) needs none of this. The browser
 * takes no touch gesture from it, and its pointer events carry every finger.
 *
 * @internal
 */
function useMapTouchPinch(
	enabled: boolean,
	framed: boolean,
	svgRef: RefObject<SVGSVGElement | null>,
	handler: (event: TouchEvent) => boolean,
) {
	// The handler reads the gesture's refs, and the listener binds once while the
	// frame has an area, not once per render. A resize mid-pinch keeps the
	// listeners on the contacts' own targets.
	const onTouch = useEffectEvent(handler)

	useEffect(() => {
		const svg = svgRef.current

		// `framed` is the beat the SVG mounts on, as in the wheel's effect.
		if (!enabled || !framed || svg === null) return

		// The nodes that the contacts landed on, each with listeners of its own.
		const followed = new Set<EventTarget>()

		// An event on a node still in the tree reaches the node's listener and
		// then the SVG's. It applies once.
		let prevEvent: TouchEvent | null = null

		function listener(event: TouchEvent) {
			if (event === prevEvent) return

			prevEvent = event

			if (!onTouch(event)) {
				unfollow()

				return
			}

			if (event.type !== 'touchstart') return

			for (const touch of event.changedTouches) follow(touch.target)
		}

		function follow(target: EventTarget) {
			if (target === svg || followed.has(target)) return

			followed.add(target)

			for (const type of FOLLOWED_TOUCH_EVENTS) {
				target.addEventListener(type, listener as EventListener, { passive: false })
			}
		}

		function unfollow() {
			for (const target of followed) {
				for (const type of FOLLOWED_TOUCH_EVENTS) {
					target.removeEventListener(type, listener as EventListener)
				}
			}

			followed.clear()
		}

		for (const type of TOUCH_EVENTS) svg.addEventListener(type, listener, { passive: false })

		return () => {
			for (const type of TOUCH_EVENTS) svg.removeEventListener(type, listener)

			unfollow()
		}
	}, [enabled, framed, svgRef])
}

/** The pinch events that WebKit sends, which zoom the page unless canceled. */
const GESTURE_EVENTS = ['gesturestart', 'gesturechange'] as const

/** The touch events that a contact's own target listens for, once it has landed. */
const FOLLOWED_TOUCH_EVENTS = ['touchmove', 'touchend', 'touchcancel'] as const

/** Every touch event that changes the contacts on the plot. */
const TOUCH_EVENTS = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const

/**
 * The contacts down on the plot after a touch event, by touch identifier, in
 * viewport coordinates. A contact is the plot's if it landed there: `held` has it
 * already, or this `touchstart` brings it. Read by identifier, not by target.
 * Thus a finger keeps the pinch when the dot it landed on regroups out of the
 * tree. A
 * finger that landed off the plot is never one of its contacts.
 */
function readContacts(event: TouchEvent, held: Map<number, MapPoint2D>): Map<number, MapPoint2D> {
	const landed = new Set<number>()

	if (event.type === 'touchstart') {
		for (const touch of event.changedTouches) landed.add(touch.identifier)
	}

	const contacts = new Map<number, MapPoint2D>()

	for (const touch of event.touches) {
		if (held.has(touch.identifier) || landed.has(touch.identifier)) {
			contacts.set(touch.identifier, { x: touch.clientX, y: touch.clientY })
		}
	}

	return contacts
}

/** The first two contacts, as one key. A change says the pinch has a new pair to measure. */
function pairKey(contacts: Map<number, MapPoint2D>): string {
	return [...contacts.keys()].slice(0, 2).join()
}

/**
 * Answers a wheel event that arrives with the modifier let go. It is the tail of
 * a stream the key armed, or a scroll the page is owed.
 *
 * A trackpad keeps sending after the fingers leave, and the key can go before
 * that stream does. Handing the rest of it back would scroll the page a little
 * under a reader who only meant to stop zooming. The map therefore swallows it,
 * and only swallows it, since the release is what stops the zoom. It is the tail
 * and never a fresh gesture, because momentum only decays. A push that grew is a
 * hand back on the trackpad, and that ends the map's claim rather than extending
 * it.
 *
 * @internal
 */
function takeWheelTail(
	event: WheelEvent,
	push: number,
	stream: RefObject<MapWheelStream | null>,
	hold: (push: number, coasting: boolean) => void,
) {
	const held = stream.current

	if (held === null || !wheelDecays(push, held.push, held.coasting)) {
		stream.current = null

		return
	}

	event.preventDefault()

	// Claimed on the tail as on a notch, so the stream stays live across the gaps
	// in it: the settle that ends the gesture is the same one that ends this. The
	// stream is running down by the time it gets here, and says so, so the rest of
	// it is held through the plateau the decay ends on.
	hold(push, true)
}
