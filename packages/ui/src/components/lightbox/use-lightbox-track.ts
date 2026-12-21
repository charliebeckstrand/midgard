'use client'

import type { AnimationPlaybackControls } from 'motion'
import { animate } from 'motion'
import type { MouseEvent, PointerEvent, RefObject } from 'react'
import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useDragCursorHold } from '../../hooks/use-drag-cursor'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { AxisGate, AxisIntent } from '../../primitives/touch/touch-axis-intent'
import { createAxisGate } from '../../primitives/touch/touch-axis-intent'
import { isTouchFollowOnTap } from '../../primitives/touch/use-touch-tap'
import { k } from '../../recipes/kata/lightbox'
import { holdTextSelection } from '../../utilities/hold-text-selection'
import { isPrimaryPress } from '../../utilities/primary-press'
import type { Size } from '../../utilities/size'
import type { LightboxPoint, LightboxSample, LightboxTap } from './lightbox-utilities'
import {
	RESTING_TRANSFORM,
	SWIPE_EDGE_RESISTANCE,
	SWIPE_THRESHOLD,
	dismissFrame,
	dismisses,
	parseMatrix,
	recordSample,
	releaseSpeed,
	swipeStep,
} from './lightbox-utilities'
import type { LightboxZoom } from './use-lightbox-zoom'
import { useLightboxZoom } from './use-lightbox-zoom'

/** Options for {@link useLightboxTrack}. @internal */
export type LightboxTrackOptions = {
	/** The index of the photo in the center slot. */
	index: number
	/** The count of the photos. */
	count: number
	/** Shows another photo. The track calls it when a step lands. */
	onIndexChange: (index: number) => void
	/**
	 * The place of the photo in the slot on the side `step` of the center. It
	 * is the photo next to the center, or the photo that a link puts there (see
	 * `onLink`). A place outside the photos tells that the slot is empty.
	 */
	beside: (step: -1 | 1) => number
	/**
	 * Links the photo in the center to the photo at the place `to`, or ends the
	 * link with `null`. While the link stays, each of the two photos holds the
	 * slot next to the other, on its side of the line, in place of its
	 * neighbor. The track ends the link when it comes to rest.
	 */
	onLink: (to: number | null) => void
	/**
	 * Called when a slide starts, with the index of the photo that it ends on.
	 * That is the photo that it steps to, or the photo in the center when it
	 * slides back. The controls can thus move with the slide.
	 */
	onAim: (index: number) => void
	/** A tap on the stage: a click that does not end a swipe. */
	onTap: (event: MouseEvent<HTMLElement>) => void
	/** A swipe that closes the viewer. */
	onDismiss: () => void
	/** The scrim and the controls, which fade as a swipe to close travels. */
	dimmed: () => readonly (HTMLElement | null)[]
}

/** The steps and the swipe that a {@link useLightboxTrack} gives. @internal */
export type LightboxTrack = {
	/**
	 * Steps to the photo after (`1`) or before (`-1`). It does nothing past the
	 * first or the last photo. It first ends a live press.
	 */
	step: (step: -1 | 1) => void
	/**
	 * Shows the photo at a place in the photos. The photo slides in as a step
	 * does, from the side of its place. A photo farther away than the next one
	 * first takes the slot on that side, so the slide passes no photo between
	 * them. It first ends a live press.
	 */
	go: (index: number) => void
	/**
	 * Shows the photo at a place in the photos at once, with no slide, as a
	 * scrub of the thumbnails does. It first ends a live press and lands a slide
	 * that runs.
	 */
	show: (index: number) => void
	/**
	 * Stops a step that runs and a swipe that a finger holds, and holds the
	 * track and the photo where they are.
	 */
	halt: () => void
	/**
	 * Slides the track back to rest from where it paints, after a {@link halt}.
	 * Under reduced motion it puts the track at rest at once.
	 */
	settle: () => void
	/** The zoom of the photo in the center. */
	zoom: LightboxZoom
	/** The pointer handlers of the stage. */
	handlers: LightboxPointerHandlers & { onClick: (event: MouseEvent<HTMLElement>) => void }
	/**
	 * The pointer handlers of a control that a swipe along the line moves the
	 * track from, such as the pill of the step buttons. A press on the control
	 * takes the track only when it drags along the line (see `controlIntent`),
	 * so a press that does not travel stays the press of the control. A finger
	 * that moves more across the line ends the press, as the one-axis touch rule
	 * does where the browser pans. The modal overlay of the viewer takes each pan
	 * of the page, so here the press only ends. A pen that moves across the line
	 * keeps its wait.
	 */
	controlHandlers: LightboxPointerHandlers
}

/** The pointer handlers of a surface that a swipe starts on. */
type LightboxPointerHandlers = {
	onPointerDown: (event: PointerEvent<HTMLElement>) => void
	onPointerMove: (event: PointerEvent<HTMLElement>) => void
	onPointerUp: (event: PointerEvent<HTMLElement>) => void
	onPointerCancel: (event: PointerEvent<HTMLElement>) => void
	onLostPointerCapture: (event: PointerEvent<HTMLElement>) => void
}

/** A press on the stage, from the first contact to the lift. */
type Press = {
	id: number
	/** The kind of pointer that pressed. Only a touch pinches with a second touch. */
	type: string
	x: number
	y: number
	/** The travel that the track painted when the press started, in px. */
	base: number
	/**
	 * What the press does once it has an intent (see `resolveIntent`): `'swipe'`
	 * along the line steps, `'dismiss'` closes, and `'pan'` moves a zoomed
	 * photo. A second finger makes the press a `'pinch'`.
	 */
	mode: 'wait' | 'swipe' | 'dismiss' | 'pan' | 'pinch'
	/** The point of each finger on the stage now. */
	points: Map<number, LightboxPoint>
	/** The points of the two fingers when the pinch started. */
	pinch: readonly [LightboxPoint, LightboxPoint] | null
	/** Whether the line runs right to left. The swipe reads it once, when it starts. */
	rtl: boolean
	/** The stage, which a swipe to close raises above the controls. */
	stage: HTMLElement | null
	/** The photo that a swipe to close moves, and its size at rest. */
	photo: HTMLElement | null
	size: Size
	/** The frame that a swipe to close paints now. */
	frame: { transform: string; opacity: number }
	/** The recent points of the press, for the speed at the lift. */
	samples: LightboxSample[]
	/**
	 * Whether the press started on a control. It only swipes along the line, and
	 * it takes the track only when it drags along the line (see `controlIntent`).
	 */
	along: boolean
	/** The one-axis gate of a finger or a pen on a control (`createAxisGate`). */
	gate: AxisGate | null
}

/** A press that `event` starts, with the travel `base` that the track paints. */
function createPress(event: PointerEvent, base: number, along: boolean): Press {
	const point = { x: event.clientX, y: event.clientY }

	return {
		id: event.pointerId,
		type: event.pointerType,
		...point,
		base,
		mode: 'wait',
		points: new Map([[event.pointerId, point]]),
		pinch: null,
		rtl: false,
		stage: null,
		photo: null,
		size: { width: 0, height: 0 },
		frame: { transform: RESTING_TRANSFORM, opacity: 1 },
		samples: [{ ...point, time: event.timeStamp }],
		along,
		gate: along && event.pointerType !== 'mouse' ? createAxisGate(event, 'horizontal') : null,
	}
}

/**
 * Whether a press holds the track. A press on a control that does not drag
 * along the line yet (see `controlIntent`) does not, so its lift or its cancel
 * leaves the track as it is, and a press of a step button stays the press of
 * the button.
 */
function holdsTrack(press: Press): boolean {
	return !press.along || press.mode !== 'wait'
}

/** The slot of a photo by its place from the center: `-1`, `0`, or `1`. */
function slotAt(track: HTMLElement, offset: number): HTMLElement | null {
	return track.querySelector<HTMLElement>(`:scope > [data-offset="${offset}"]`)
}

/**
 * The travel of the track, in px, that puts the slot at `offset` in the
 * center. The slots sit on the logical line, so the travel reads their layout
 * and a right-to-left stage needs no rule of its own.
 */
function travelTo(track: HTMLElement, offset: number): number {
	const center = slotAt(track, 0)

	const slot = slotAt(track, offset)

	if (!center || !slot) return 0

	return center.offsetLeft - slot.offsetLeft
}

/**
 * What a press on a control means now: a drag along the line, a press, or a
 * pan. A finger or a pen follows the one-axis touch rule through its gate
 * (`createAxisGate`). A mouse does not pan, so it drags past the threshold of
 * a swipe in any direction, and the swipe reads only its move along the line.
 */
function controlIntent(press: Press, event: PointerEvent): AxisIntent {
	const to = { x: event.clientX, y: event.clientY }

	if (press.gate !== null) return press.gate.read(to)

	return Math.max(Math.abs(to.x - press.x), Math.abs(to.y - press.y)) < SWIPE_THRESHOLD
		? 'press'
		: 'drag'
}

/**
 * What a press means once it travels: `'swipe'` along the line, `'dismiss'` up
 * or down, or `'wait'` while it stays inside the threshold. A press on a zoomed
 * photo is a `'pan'` in any direction. With one photo, there is no photo to
 * swipe to, so a press in any direction is `'dismiss'`. A press that catches
 * the track between two photos is a `'swipe'`, and so is a press on a control
 * that drags along the line (see `controlIntent`).
 */
function resolveIntent(
	press: Press,
	event: PointerEvent,
	count: number,
	zoomed: boolean,
): Press['mode'] {
	const dx = Math.abs(event.clientX - press.x)

	const dy = Math.abs(event.clientY - press.y)

	if (press.along) return controlIntent(press, event) === 'drag' ? 'swipe' : 'wait'

	if (Math.max(dx, dy) < SWIPE_THRESHOLD) return 'wait'

	if (zoomed) return 'pan'

	if (count < 2) return 'dismiss'

	return press.base === 0 && dy > dx ? 'dismiss' : 'swipe'
}

/** Paints the scrim and the controls at `opacity`. */
function dim(elements: readonly (HTMLElement | null)[], opacity: number) {
	for (const element of elements) if (element) element.style.opacity = String(opacity)
}

/** The travel that the track paints now, in px, while a tween moves it too. */
function paintedTravel(track: HTMLElement): number {
	return parseMatrix(getComputedStyle(track).transform)[4] ?? 0
}

function paint(track: HTMLElement, travel: number) {
	track.style.transform = travel === 0 ? 'none' : `translateX(${travel}px)`
}

/**
 * Moves the photos of a lightbox along the line. The track holds a slot for
 * the photo in the center and a slot for each photo next to it. A step slides
 * the track by one slot, and when the slide lands, the root shows the new
 * photo. That commit puts the new photo in the center slot, so the track
 * goes back to rest in the same frame and nothing moves on the screen.
 *
 * A slide to a photo farther away links it to the photo in the center (see
 * `onLink`) first. The photo thus takes the slot next to the center, and the
 * slide is one step long. The link stays until the track comes to rest, so a
 * slide that a press stops keeps the photo that it left next to the one it
 * lands, and a swipe back goes to that photo.
 *
 * A swipe on the stage moves the track with the finger. At the lift, it steps
 * when it traveled far enough or fast enough (see `swipeStep`), and it
 * slides back otherwise. Past the first or the last photo, the track follows
 * the finger at a fraction of its travel. A press that moves more up or down
 * than along the line, or any press on the only photo, moves the photo with the
 * finger instead, and the scrim and the controls fade as it travels. At the
 * lift, it closes the viewer when it traveled far enough or fast enough (see
 * `dismisses`), and the photo goes back to rest otherwise. It also goes back
 * when the owner of a controlled viewer keeps the viewer open. A click that
 * ends a swipe is not a tap.
 *
 * A press on a zoomed photo pans it, and a second finger makes a pinch (see
 * `useLightboxZoom`). Two taps on the photo zoom it in or out. A step takes a
 * zoomed photo back to rest.
 *
 * A step or a press during a slide does not wait for it. The slide lands its
 * photo at once, and the track keeps the travel that it paints, so the next
 * step or the finger moves on from there. A step or a press during the restore
 * of a swipe to close puts the photo at rest at once.
 *
 * A press ends at the lift of its pointer. It also ends, as a cancel does, at
 * a move with no button down, which is a lift that went to a control and not
 * to the stage. It ends when the stage loses the capture of its pointer, and
 * at a cancel of its own pointer. A cancel of a finger that the press ignores
 * does not end it. A step and a new press end the live press first.
 *
 * Each move writes only `transform` and `opacity` on elements with layers of
 * their own, so it paints nothing. Under reduced motion, a step lands at
 * once. A swipe still follows the finger, because the reader moves it.
 *
 * @internal
 */
export function useLightboxTrack(
	trackRef: RefObject<HTMLElement | null>,
	{
		index,
		count,
		onIndexChange,
		beside,
		onLink,
		onAim,
		onTap,
		onDismiss,
		dimmed,
	}: LightboxTrackOptions,
): LightboxTrack {
	const readReducedMotion = usePrefersReducedMotionReader()

	// The travel that the track paints now, in px.
	const travel = useRef(0)

	const running = useRef<AnimationPlaybackControls | null>(null)

	// The step that the slide which runs lands: `0` for a slide back to rest,
	// and `null` while no slide runs.
	const sliding = useRef<-1 | 0 | 1 | null>(null)

	// The fades of the scrim and the controls back in, after a swipe to close.
	const fading = useRef<AnimationPlaybackControls[]>([])

	// Puts the photo of a swipe to close at rest at once, while its restore runs.
	const restoring = useRef<(() => void) | null>(null)

	// Whether a link puts a photo farther away in a slot next to the center.
	const linked = useRef(false)

	const press = useRef<Press | null>(null)

	const swipedRef = useRef(false)

	const zoom = useLightboxZoom(trackRef)

	// The last tap on the photo, which the next one can make a double tap.
	const prevTap = useRef<LightboxTap | null>(null)

	// The track follows a swipe of a mouse too, so the page holds the closed hand.
	const cursor = useDragCursorHold()

	// The place of the photo in the slot at `offset` from the center.
	const placeAt = (offset: -1 | 0 | 1) => (offset === 0 ? index : beside(offset))

	const canStep = (step: -1 | 1) => {
		const to = beside(step)

		return to >= 0 && to < count
	}

	// The commit and the reset happen in one task, so the browser paints the new
	// center slot at rest and never the old slot at rest. At rest, no photo
	// beside the center is in view, so the link ends.
	const rest = (track: HTMLElement | null) => {
		travel.current = 0

		if (track) paint(track, 0)

		if (linked.current) {
			linked.current = false

			flushSync(() => onLink(null))
		}
	}

	// Puts the photo at the place `to` in the center slot, with the track at rest.
	const landAt = (to: number) => {
		flushSync(() => onIndexChange(to))

		rest(trackRef.current)
	}

	// Reads the place of the photo beside the center when the slide lands, not
	// when it starts.
	const land = useStableEvent((step: -1 | 1) => landAt(placeAt(step)))

	const slide = (track: HTMLElement, to: number, step: -1 | 0 | 1, then: () => void) => {
		// Each slide ends at rest: the commit that follows it puts the photo it
		// slid to in the center slot. Motion writes the end of a tween in a later
		// frame, so the tween must end at `none` too, or it moves the track again.
		const controls = animate(
			track,
			{
				transform: [`translateX(${travel.current}px)`, `translateX(${to}px)`],
				transitionEnd: { transform: 'none' },
			},
			k.motion.step,
		)

		running.current = controls

		sliding.current = step

		onAim(placeAt(step))

		controls.finished.then(() => {
			if (running.current !== controls) return

			running.current = null

			sliding.current = null

			then()
		})
	}

	const settle = () => {
		const track = trackRef.current

		if (!track || travel.current === 0) return

		if (readReducedMotion()) rest(track)
		else slide(track, 0, 0, () => rest(track))
	}

	// Stops a slide where it paints. A slide to a photo lands that photo at once,
	// and the track then paints the same place from the new center slot, so
	// nothing moves on the screen. The restore of a swipe to close puts the
	// photo at rest at once. It returns `false` when the track is not there.
	const interrupt = useStableEvent((): boolean => {
		const controls = running.current

		const step = sliding.current

		const track = trackRef.current

		if (!controls) return true

		if (step === null) {
			running.current = null

			controls.cancel()

			restoring.current?.()

			return true
		}

		if (!track) return false

		const painted = paintedTravel(track)

		// The travel from the old center slot to the slot that the slide lands.
		const offset = step === 0 ? 0 : travelTo(track, step)

		running.current = null

		sliding.current = null

		// `stop` writes the value that it stopped at in a later frame, over the
		// travel that the track paints below, so the slide is canceled instead.
		controls.cancel()

		// A link stays, so the photo that the slide left keeps its slot next to
		// the photo that it lands.
		if (step !== 0) flushSync(() => onIndexChange(placeAt(step)))

		travel.current = painted - offset

		paint(track, travel.current)

		return true
	})

	// Slides to the photo after or before the one in the center, from the
	// travel that the track paints now.
	const advance = useStableEvent((direction: -1 | 1) => {
		const track = trackRef.current

		if (!track) return

		if (!canStep(direction)) {
			settle()

			return
		}

		if (readReducedMotion()) {
			land(direction)

			return
		}

		slide(track, travelTo(track, direction), direction, () => land(direction))
	})

	// A step takes a zoomed photo back to rest as it slides away. A press that
	// is live ends first, so the finger and the step do not both move the track.
	// It tells whether the track is there to move.
	const takeTrack = (): boolean => {
		abandon()

		if (!interrupt()) return false

		zoom.reset()

		return true
	}

	const step = (direction: -1 | 1) => {
		if (takeTrack()) advance(direction)
	}

	// Reads `index` after `interrupt`, which can land a slide and move it.
	const goFromRest = useStableEvent((to: number) => {
		if (to === index || to < 0 || to >= count) {
			settle()

			return
		}

		const direction = to > index ? 1 : -1

		// The photo takes the slot on its side before the slide starts, so the
		// slide reads the new slot.
		if (beside(direction) !== to) {
			linked.current = true

			flushSync(() => onLink(to))
		}

		advance(direction)
	})

	const go = (to: number) => {
		if (takeTrack()) goFromRest(to)
	}

	// Reads `index` after `interrupt`, which can land a slide and move it.
	const showFromRest = useStableEvent((to: number) => {
		if (to === index || to < 0 || to >= count) rest(trackRef.current)
		else landAt(to)
	})

	const show = (to: number) => {
		if (takeTrack()) showFromRest(to)
	}

	// A swipe to close that does not close puts the photo back at rest, brings
	// back the scrim and the controls, and puts the stage back under the controls.
	const restore = (current: Press) => {
		const { stage, photo, frame } = current

		if (!photo) return

		const lower = () => stage?.toggleAttribute('data-raised', false)

		// The end of the restore, at once. `stop` writes the value that it stopped
		// at in a later frame, and `cancel` does not, so the rest below stays.
		const finish = () => {
			restoring.current = null

			for (const fade of fading.current) fade.cancel()

			fading.current = []

			photo.style.transform = 'none'

			dim(dimmed(), 1)

			lower()
		}

		if (readReducedMotion()) {
			finish()

			return
		}

		restoring.current = finish

		fading.current = dimmed().flatMap((element) =>
			element ? [animate(element, { opacity: [frame.opacity, 1] }, k.motion.step)] : [],
		)

		const controls = animate(
			photo,
			{
				transform: [frame.transform, RESTING_TRANSFORM],
				transitionEnd: { transform: 'none' },
			},
			k.motion.step,
		)

		running.current = controls

		controls.finished.then(() => {
			if (running.current !== controls) return

			running.current = null

			restoring.current = null

			lower()
		})
	}

	// Ends the live press with no lift, as a cancel does: what the press moved
	// goes back to rest.
	const abandon = () => {
		const current = press.current

		if (!current) return

		press.current = null

		cursor.end()

		if (!holdsTrack(current)) return

		if (current.mode === 'pan' || current.mode === 'pinch') zoom.release()
		else if (current.mode === 'dismiss') restore(current)
		else settle()
	}

	// Ends the live press when it holds the pointer `pointerId`.
	const abandonFor = (pointerId: number) => {
		if (press.current?.points.has(pointerId)) abandon()
	}

	// A press with an intent (see `resolveIntent`) starts a swipe along the line or
	// up and down. It reads the layout once, here, and never during the moves.
	const begin = (current: Press, track: HTMLElement, event: PointerEvent<HTMLElement>) => {
		// A finger on a control that moves more across the line is a pan of the
		// browser, so the press ends, and the control keeps no press.
		if (current.along && controlIntent(current, event) === 'pan') {
			abandon()

			return false
		}

		current.mode = resolveIntent(current, event, count, zoom.zoomed())

		if (current.mode === 'wait') return false

		if (current.mode === 'pan') zoom.hold()

		// A press on a control takes the track now. It catches a slide where it
		// is, as a press on the stage does when it starts, and a step takes a
		// zoomed photo back to rest.
		if (current.along) {
			interrupt()

			zoom.reset()

			current.base = travel.current
		}

		current.rtl = isRtl(track)

		// The photo moves over the controls.
		if (current.mode === 'dismiss') {
			current.stage = event.currentTarget

			current.stage.toggleAttribute('data-raised', true)
		}

		current.photo = slotAt(track, 0)?.querySelector<HTMLElement>('img') ?? null

		current.size = {
			width: current.photo?.offsetWidth ?? 0,
			height: current.photo?.offsetHeight ?? 0,
		}

		swipedRef.current = true

		prevTap.current = null

		event.currentTarget.setPointerCapture(event.pointerId)

		cursor.start()

		return true
	}

	// A second finger on the stage turns a press that has not moved, or a pan,
	// into a pinch. A press during a swipe or a slide keeps its one finger.
	const pinch = (current: Press, event: PointerEvent<HTMLElement>) => {
		const first = current.points.get(current.id)

		// A press on a control only swipes.
		if (!first || current.pinch || current.base !== 0 || current.along) return

		if (current.mode !== 'wait' && current.mode !== 'pan') return

		const second = { x: event.clientX, y: event.clientY }

		current.points.set(event.pointerId, second)

		current.mode = 'pinch'

		current.pinch = [first, second]

		swipedRef.current = true

		prevTap.current = null

		event.currentTarget.setPointerCapture(current.id)

		event.currentTarget.setPointerCapture(event.pointerId)

		zoom.hold()
	}

	// The lift of one finger of a pinch: the finger that stays pans the photo
	// from where it is.
	const unpinch = (current: Press, pointerId: number) => {
		current.points.delete(pointerId)

		const [stays] = current.points

		if (!stays) return

		const [id, point] = stays

		current.id = id

		current.x = point.x

		current.y = point.y

		current.mode = 'pan'

		current.pinch = null

		zoom.hold()
	}

	// A lift that did not move is a tap. Two taps on the photo zoom it.
	const tapAt = (current: Press, event: PointerEvent<HTMLElement>) => {
		const onPhoto = event.target instanceof HTMLImageElement && current.base === 0

		const tap = { x: event.clientX, y: event.clientY, at: event.timeStamp }

		if (onPhoto && prevTap.current !== null && isTouchFollowOnTap(prevTap.current, tap)) {
			prevTap.current = null

			zoom.toggle(tap)

			return
		}

		prevTap.current = onPhoto ? tap : null
	}

	// Moves what the press holds: a zoomed photo, the photo of a swipe to close,
	// or the track.
	const drag = (current: Press, track: HTMLElement, dx: number, dy: number) => {
		if (current.mode === 'pan') {
			zoom.pan(dx, dy)

			return
		}

		if (current.mode === 'dismiss') {
			current.frame = dismissFrame({ x: dx, y: dy }, current.size, track.clientHeight)

			if (current.photo) current.photo.style.transform = current.frame.transform

			dim(dimmed(), current.frame.opacity)

			return
		}

		const moved = current.base + dx

		// A swipe to the right shows the photo on the left, which is the photo
		// before in a left-to-right line.
		const toward = moved > 0 !== current.rtl ? -1 : 1

		travel.current = canStep(toward) ? moved : moved * SWIPE_EDGE_RESISTANCE

		paint(track, travel.current)
	}

	// Ends a press of one finger at its lift.
	const drop = (current: Press, track: HTMLElement, event: PointerEvent<HTMLElement>) => {
		if (current.mode === 'pan') {
			zoom.release()

			return
		}

		// A press that caught a slide and did not move puts the track at rest.
		if (current.mode === 'wait') {
			tapAt(current, event)

			settle()

			return
		}

		if (current.mode === 'dismiss') {
			const traveled = { x: event.clientX - current.x, y: event.clientY - current.y }

			const speed = releaseSpeed(current.samples, event.timeStamp)

			if (dismisses(traveled, speed, track.clientHeight)) {
				// The close halts the track, which drops the press. When the owner keeps
				// the viewer open, the press stays, and the photo goes back to rest.
				press.current = current

				flushSync(onDismiss)

				abandon()
			} else {
				restore(current)
			}

			return
		}

		const push = event.clientX - current.x

		const direction = swipeStep(
			current.base + push,
			push,
			releaseSpeed(current.samples, event.timeStamp).x,
			track.clientWidth,
			current.rtl,
		)

		if (direction !== 0 && canStep(direction)) step(direction)
		else settle()
	}

	const halt = () => {
		const controls = running.current

		const track = trackRef.current

		running.current = null

		// A slide stops where it paints, and the track keeps that travel, so that
		// `settle` and the next press start from it. `stop` writes the value that
		// it stopped at in a later frame, over a `settle` that starts before it,
		// so the slide is canceled instead.
		if (controls && track && sliding.current !== null) {
			travel.current = paintedTravel(track)

			controls.cancel()

			paint(track, travel.current)
		} else {
			controls?.stop()
		}

		sliding.current = null

		for (const fade of fading.current) fade.stop()

		fading.current = []

		restoring.current = null

		// A finger that still holds the photo lets go of it.
		press.current = null

		cursor.end()
	}

	// A move of the pointer of the live press.
	const move = (event: PointerEvent<HTMLElement>) => {
		const current = press.current

		const track = trackRef.current

		if (!current || !track || !current.points.has(event.pointerId)) return

		// The surface did not get the lift, such as a release over a control.
		if (event.buttons === 0) {
			abandon()

			return
		}

		current.points.set(event.pointerId, { x: event.clientX, y: event.clientY })

		if (current.mode === 'pinch') {
			const [a, b] = current.points.values()

			if (current.pinch && a && b) zoom.pinch(current.pinch, [a, b])

			return
		}

		const dx = event.clientX - current.x

		const dy = event.clientY - current.y

		if (current.mode === 'wait' && !begin(current, track, event)) return

		recordSample(current.samples, { x: event.clientX, y: event.clientY, time: event.timeStamp })

		drag(current, track, dx, dy)
	}

	// The lift of a pointer.
	const lift = (event: PointerEvent<HTMLElement>) => {
		const current = press.current

		const track = trackRef.current

		// The lift of a finger that the press does not hold, such as a press on a control.
		if (current && !current.points.has(event.pointerId)) return

		if (current?.mode === 'pinch') {
			unpinch(current, event.pointerId)

			return
		}

		press.current = null

		cursor.end()

		if (!current || !track || !holdsTrack(current)) return

		drop(current, track, event)
	}

	const lose = (event: PointerEvent<HTMLElement>) => {
		// The capture of a touch moves from the element under the finger to the
		// surface when the press travels. That loss is not the end of the press.
		if (event.target !== event.currentTarget) return

		abandonFor(event.pointerId)
	}

	// A cancel from a finger that the press ignores leaves the press live.
	const cancel = (event: PointerEvent<HTMLElement>) => abandonFor(event.pointerId)

	return {
		step,
		go,
		show,
		halt,
		settle,
		zoom,
		handlers: {
			onPointerDown: (event) => {
				const held = press.current

				// While a press holds, a press of another pointer starts nothing. A second
				// finger joins a touch on the stage as a pinch. While a pen or a mouse
				// presses, the touch of a palm is a primary press too, and it takes nothing.
				if (held && event.pointerId !== held.id) {
					if (event.pointerType === 'touch' && held.type === 'touch') pinch(held, event)

					return
				}

				swipedRef.current = false

				if (!isPrimaryPress(event)) return

				// A press on a control is the control's own.
				if (event.target instanceof Element && event.target.closest('button')) return

				holdTextSelection(event)

				// A press that is still live lost its lift.
				abandon()

				// A press during a slide catches the track where it is, and a press
				// during a restore catches the photo at rest.
				if (!interrupt()) return

				press.current = createPress(event, travel.current, false)
			},
			// A mouse has no implicit capture, so the moves of a press on a control
			// can come to the stage before the swipe captures the pointer.
			onPointerMove: move,
			onPointerUp: lift,
			onPointerCancel: cancel,
			onLostPointerCapture: lose,
			onClick: (event) => {
				// The click that ends a swipe is not a tap.
				if (swipedRef.current) swipedRef.current = false
				else onTap(event)
			},
		},
		controlHandlers: {
			// The press does not take the track yet, so a slide runs on under a press
			// of a step button, and the click of the button steps from there.
			onPointerDown: (event) => {
				if (press.current || !isPrimaryPress(event)) return

				holdTextSelection(event)

				press.current = createPress(event, travel.current, true)
			},
			// A press on the stage can move over a control before the swipe captures
			// the pointer. It stays the press of the stage.
			onPointerMove: (event) => {
				if (press.current?.along) move(event)
			},
			onPointerUp: lift,
			onPointerCancel: cancel,
			onLostPointerCapture: lose,
		},
	}
}
