'use client'

import type { AnimationPlaybackControls } from 'motion'
import { animate } from 'motion'
import type { MouseEvent, PointerEvent, RefObject } from 'react'
import { useEffectEvent, useLayoutEffect, useRef, useState, useTransition } from 'react'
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
import { slotAt } from './lightbox-flight'
import type { LightboxLink, LightboxPoint, LightboxSample, LightboxTap } from './lightbox-utilities'
import {
	SWIPE_EDGE_RESISTANCE,
	SWIPE_THRESHOLD,
	dismisses,
	parseMatrix,
	placeBeside,
	recordSample,
	releaseSpeed,
	swipeStep,
} from './lightbox-utilities'
import type { LightboxViewPhoto } from './types'
import type { LightboxPose } from './use-lightbox-pose'

/** Options for {@link useLightboxTrack}. @internal */
export type LightboxTrackOptions = {
	/** The photos that the viewer can show. */
	photos: readonly LightboxViewPhoto[]
	/** The place in `photos` of the photo in the center slot. */
	index: number
	/** Shows another photo. The track calls it when a step lands. */
	onIndexChange: (index: number) => void
	/** The pose of the photo in the center, which a press moves too. */
	pose: LightboxPose
	/** A tap on the stage: a click that does not end a swipe. */
	onTap: (event: MouseEvent<HTMLElement>) => void
	/** A swipe that closes the viewer. */
	onDismiss: () => void
}

/** The steps and the swipe that a {@link useLightboxTrack} gives. @internal */
export type LightboxTrack = {
	/**
	 * The place in `photos` of the photo that the viewer goes to: the photo that
	 * a slide ends on, from the start of the slide, or else the photo in the
	 * center. The controls show this photo, so they move with the slide.
	 */
	at: number
	/** Whether a swipe asked for the close, and the owner has not answered yet. */
	asking: () => boolean
	/** The two photos that a slide to a photo farther away puts next to each other. */
	link: LightboxLink | null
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
	 * track where it is.
	 */
	halt: () => void
	/**
	 * Slides the track back to rest from where it paints, after a {@link halt}.
	 * Under reduced motion it puts the track at rest at once.
	 */
	settle: () => void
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
	/**
	 * The travel that the track painted when the press started, in px. From the
	 * start of a swipe, it is the travel of a finger that paints the track there.
	 */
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

	if (press.base !== 0) return 'swipe'

	return count < 2 || dy > dx ? 'dismiss' : 'swipe'
}

/** A slide that runs: its tween, the step that it lands, and the photo that it ends on. */
type Slide = {
	controls: AnimationPlaybackControls
	/** `0` for a slide back to rest. */
	step: -1 | 0 | 1
	/**
	 * The `photo.index` of the photo that the slide ends on. It is not a place in
	 * `photos`, because a load or a failure of a thumbnail moves the places
	 * during a slide.
	 */
	to: number | undefined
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
 * A slide knows the photo that it ends on, not a count of steps. When the owner
 * shows another photo during a slide, the slide ends at once, with that photo
 * in the center. A photo that comes to the center starts at rest.
 *
 * A slide to a photo farther away links it to the photo in the center first.
 * The photo thus takes the slot next to the center, and the slide is one step
 * long. The link stays until the track comes to rest, so a slide that a press
 * stops keeps the photo that it left next to the one it lands, and a swipe
 * back goes to that photo.
 *
 * A swipe on the stage moves the track with the finger. At the lift, it steps
 * when it traveled far enough or fast enough (see `swipeStep`), and it
 * slides back otherwise. Past the first or the last photo, the track follows
 * the finger at a fraction of its travel. A press that moves more up or down
 * than along the line, or any press on the only photo, moves the photo with the
 * finger instead, and the scrim and the controls fade as it travels. At the
 * lift, it closes the viewer when it traveled far enough or fast enough (see
 * `dismisses`), and the photo goes back to rest otherwise. A click that ends a
 * swipe is not a tap.
 *
 * The track asks for the close, and starts a transition in the same event. The
 * photo stays where the finger left it until that transition commits. The
 * owner of a controlled viewer can answer in a transition of its own. A router
 * that holds the open photo in the address does so. That answer is in the same
 * commit. When the viewer is still open after it, the photo goes back to rest.
 * No press, no key, and no step takes the photo before the answer.
 *
 * A press on a zoomed photo pans it, and a second finger makes a pinch (see
 * `useLightboxPose`). Two taps on the photo zoom it in or out. A step takes a
 * zoomed photo back to rest.
 *
 * A step or a press during a slide does not wait for it. The slide lands its
 * photo at once, and the track keeps the travel that it paints, so the next
 * step or the finger moves on from there. The raise of the photo, and the
 * restore of a swipe to close, go on to rest through a step or a press.
 *
 * A press ends at the lift of its pointer. It also ends, as a cancel does, at
 * a move with no button down, which is a lift that went to a control and not
 * to the stage. It ends when the stage loses the capture of its pointer, and
 * at a cancel of its own pointer. A cancel of a finger that the press ignores
 * does not end it. A step and a new press end the live press first.
 *
 * The track writes only the `transform` of its own element, and the pose of
 * the photo is with `useLightboxPose`. Under reduced motion, a step lands at
 * once. A swipe still follows the finger, because the reader moves it.
 *
 * @internal
 */
export function useLightboxTrack(
	trackRef: RefObject<HTMLElement | null>,
	{ photos, index, onIndexChange, pose, onTap, onDismiss }: LightboxTrackOptions,
): LightboxTrack {
	const readReducedMotion = usePrefersReducedMotionReader()

	// The travel that the track paints now, in px.
	const travel = useRef(0)

	const sliding = useRef<Slide | null>(null)

	// The photo that a slide ends on, while the slide runs from the photo
	// `from`. The aim ends when the slide lands, so a later change of `index`
	// back to the photo `from` does not show the photo `to` again.
	const [aim, setAim] = useState<LightboxLink | null>(null)

	// While the link stays, each of its two photos holds the slot next to the
	// other, on its side of the line, in place of its neighbor.
	const [link, setLink] = useState<LightboxLink | null>(null)

	// Whether a link stays, for a read in the task that sets it.
	const linked = useRef(false)

	const press = useRef<Press | null>(null)

	// Whether the owner has a close to answer. A close and a restore end it.
	const asked = useRef(false)

	// The transition of an ask. The answer of the owner is in the commit that ends it.
	const [answering, startAnswer] = useTransition()

	const swipedRef = useRef(false)

	// The last tap on the photo, which the next one can make a double tap.
	const prevTap = useRef<LightboxTap | null>(null)

	// The track follows a swipe of a mouse too, so the page holds the closed hand.
	const cursor = useDragCursorHold()

	const count = photos.length

	const center = photos[index]?.index

	// The place of the photo in the slot on the side `step` of the center.
	const beside = (step: -1 | 1) => placeBeside(photos, index, link, step)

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

			flushSync(() => setLink(null))
		}
	}

	// Shows the photo at the place `to`, which ends the aim in the same commit.
	const showAt = (to: number) =>
		flushSync(() => {
			setAim(null)

			onIndexChange(to)
		})

	// Puts the photo at the place `to` in the center slot, with the track at rest.
	const landAt = (to: number) => {
		showAt(to)

		rest(trackRef.current)
	}

	// The place where a slide lands. When its photo left `photos` during the
	// slide, the next photo on that side took the slot, so the slide lands that
	// photo. It is `-1` when the slot is empty.
	const findLanding = ({ step, to }: Slide): number => {
		const place = photos.findIndex((photo) => photo.index === to)

		if (place !== -1 || step === 0) return place

		return canStep(step) ? beside(step) : -1
	}

	// Lands a slide, or puts the track back at rest when the slot is empty.
	const land = useStableEvent((current: Slide) => {
		const place = findLanding(current)

		if (place !== -1) {
			landAt(place)

			return
		}

		setAim(null)

		rest(trackRef.current)
	})

	const slide = (track: HTMLElement, step: -1 | 0 | 1) => {
		const to = step === 0 ? center : photos[beside(step)]?.index

		// Each slide ends at rest: the commit that follows it puts the photo it
		// slid to in the center slot. Motion writes the end of a tween in a later
		// frame, so the tween must end at `none` too, or it moves the track again.
		const controls = animate(
			track,
			{
				transform: [
					`translateX(${travel.current}px)`,
					`translateX(${step === 0 ? 0 : travelTo(track, step)}px)`,
				],
				transitionEnd: { transform: 'none' },
			},
			k.motion.step,
		)

		const current = { controls, step, to }

		sliding.current = current

		setAim(center === undefined || to === undefined ? null : { from: center, to })

		controls.finished.then(() => {
			if (sliding.current !== current) return

			sliding.current = null

			if (step === 0) rest(track)
			else land(current)
		})
	}

	const settle = () => {
		// A halt keeps the aim of the slide that it stops, and the slide back ends it.
		setAim(null)

		const track = trackRef.current

		if (!track || travel.current === 0) return

		if (readReducedMotion()) rest(track)
		else slide(track, 0)
	}

	// Stops a slide where it paints. A slide to a photo lands that photo at once,
	// and the track then paints the same place from the new center slot, so
	// nothing moves on the screen. It returns `false` when the track is not there.
	const interrupt = useStableEvent((): boolean => {
		const current = sliding.current

		const track = trackRef.current

		if (!current) return true

		if (!track) return false

		const painted = paintedTravel(track)

		const place = findLanding(current)

		const lands = current.step !== 0 && place !== -1

		// The travel from the old center slot to the slot that the slide lands.
		const offset = lands ? travelTo(track, current.step) : 0

		sliding.current = null

		// `stop` writes the value that it stopped at in a later frame, over the
		// travel that the track paints below, so the slide is canceled instead.
		current.controls.cancel()

		// A link stays, so the photo that the slide left keeps its slot next to
		// the photo that it lands.
		if (lands) showAt(place)

		travel.current = painted - offset

		paint(track, travel.current)

		return true
	})

	// A pose and a slide are for one photo. When another photo comes to the
	// center, as a slide lands or the owner changes the photo, the photo that
	// leaves goes to rest. A slide that still runs then goes to a photo that the
	// owner did not pick, so it ends. A shift of the places in `photos` keeps
	// `photo.index`, and so keeps both.
	const shownCenter = useRef(center)

	const recenter = useEffectEvent(() => {
		pose.rest()

		const current = sliding.current

		if (!current) return

		sliding.current = null

		current.controls.cancel()

		travel.current = 0

		linked.current = false

		setAim(null)

		setLink(null)

		if (trackRef.current) paint(trackRef.current, 0)
	})

	useLayoutEffect(() => {
		if (shownCenter.current === center) return

		shownCenter.current = center

		recenter()
	}, [center])

	// The owner kept the viewer open, so the photo goes back to rest. A close
	// takes the photo from the swipe, and the restore then does nothing. The stage
	// takes it in a later layout effect of the same commit, and an owner can close
	// from a layout effect too. Both run before the microtask.
	const restore = useEffectEvent(() => {
		if (!asked.current) return

		asked.current = false

		pose.restore()
	})

	useLayoutEffect(() => {
		if (!answering) queueMicrotask(() => restore())
	}, [answering])

	// Slides to the photo after or before the one in the center, from the
	// travel that the track paints now.
	const advance = useStableEvent((direction: -1 | 1) => {
		const track = trackRef.current

		if (!track) return

		if (!canStep(direction)) {
			settle()

			return
		}

		if (readReducedMotion()) landAt(beside(direction))
		else slide(track, direction)
	})

	// A step takes a zoomed photo back to rest as it slides away. A press that
	// is live ends first, so the finger and the step do not both move the track.
	// It tells whether the track is there to move. A close that waits for its
	// answer keeps the track, because a new photo would open the viewer again.
	const takeTrack = (): boolean => {
		if (asked.current) return false

		abandon()

		if (!interrupt()) return false

		pose.unzoom()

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

			const target = photos[to]?.index

			if (center !== undefined && target !== undefined) {
				flushSync(() => setLink({ from: center, to: target }))
			}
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

	// A close that waits for its answer keeps the photo, so no press starts.
	const canPress = (event: PointerEvent) => !asked.current && isPrimaryPress(event)

	// Ends the live press with no lift, as a cancel does: what the press moved
	// goes back to rest.
	const abandon = () => {
		const current = press.current

		if (!current) return

		press.current = null

		cursor.end()

		if (!holdsTrack(current)) return

		if (current.mode === 'pan' || current.mode === 'pinch') pose.release()
		else if (current.mode === 'dismiss') pose.restore()
		else settle()
	}

	// Ends the live press when it holds the pointer `pointerId`.
	const abandonFor = (pointerId: number) => {
		if (press.current?.points.has(pointerId)) abandon()
	}

	// The part of a travel of the finger that the track follows. A swipe to the
	// right shows the photo on the left, which is the photo before in a
	// left-to-right line. It reads `index` after `interrupt`, which can land a
	// slide and move it.
	const share = useStableEvent((moved: number, rtl: boolean) =>
		canStep(moved > 0 !== rtl ? -1 : 1) ? 1 : SWIPE_EDGE_RESISTANCE,
	)

	// A press with an intent (see `resolveIntent`) starts a swipe along the line or
	// up and down. It reads the layout once, here, and never during the moves.
	const begin = (current: Press, track: HTMLElement, event: PointerEvent<HTMLElement>) => {
		// A finger on a control that moves more across the line is a pan of the
		// browser, so the press ends, and the control keeps no press.
		if (current.along && controlIntent(current, event) === 'pan') {
			abandon()

			return false
		}

		current.mode = resolveIntent(current, event, count, pose.zoomed())

		if (current.mode === 'wait') return false

		if (current.mode === 'pan') pose.hold()

		// A press on a control takes the track now. It catches a slide where it
		// is, as a press on the stage does when it starts, and a step takes a
		// zoomed photo back to rest.
		if (current.along) {
			interrupt()

			pose.unzoom()

			current.base = travel.current
		}

		current.rtl = isRtl(track)

		// The finger goes on from the travel that paints the track where the press
		// caught it, so the first move does not jump.
		if (current.mode === 'swipe') current.base /= share(current.base, current.rtl)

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

		pose.hold()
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

		pose.hold()
	}

	// A lift that did not move is a tap. Two taps on the photo zoom it.
	const tapAt = (current: Press, event: PointerEvent<HTMLElement>) => {
		const onPhoto = event.target instanceof HTMLImageElement && current.base === 0

		const tap = { x: event.clientX, y: event.clientY, at: event.timeStamp }

		if (onPhoto && prevTap.current !== null && isTouchFollowOnTap(prevTap.current, tap)) {
			prevTap.current = null

			pose.toggle(tap)

			return
		}

		prevTap.current = onPhoto ? tap : null
	}

	// Moves what the press holds: a zoomed photo, the photo of a swipe to close,
	// or the track.
	const drag = (current: Press, track: HTMLElement, dx: number, dy: number) => {
		if (current.mode === 'pan') {
			pose.pan(dx, dy)

			return
		}

		if (current.mode === 'dismiss') {
			pose.carry(dx, dy)

			return
		}

		const moved = current.base + dx

		travel.current = moved * share(moved, current.rtl)

		paint(track, travel.current)
	}

	// Ends a press of one finger at its lift.
	const drop = (current: Press, track: HTMLElement, event: PointerEvent<HTMLElement>) => {
		if (current.mode === 'pan') {
			pose.release()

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
				asked.current = true

				startAnswer(() => {})

				// The call is outside the transition. An owner that sets its state
				// directly thus closes now, also while an async action of the page waits.
				onDismiss()
			} else {
				pose.restore()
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
		const current = sliding.current

		const track = trackRef.current

		sliding.current = null

		// A slide stops where it paints, and the track keeps that travel, so that
		// `settle` and the next press start from it. `stop` writes the value that
		// it stopped at in a later frame, over a `settle` that starts before it,
		// so the slide is canceled instead.
		if (current && track) {
			travel.current = paintedTravel(track)

			current.controls.cancel()

			paint(track, travel.current)
		}

		// A finger that still holds the photo lets go of it.
		press.current = null

		asked.current = false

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

			if (current.pinch && a && b) pose.pinch(current.pinch, [a, b])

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

	// When the photo `to` is not in `photos`, the controls show the photo in the center.
	const aimedAt =
		aim && center === aim.from ? photos.findIndex((photo) => photo.index === aim.to) : -1

	return {
		at: aimedAt === -1 ? index : aimedAt,
		asking: () => asked.current,
		link,
		step,
		go,
		show,
		halt,
		settle,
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

				if (!canPress(event)) return

				// A press on a control is the control's own.
				if (event.target instanceof Element && event.target.closest('button')) return

				holdTextSelection(event)

				// A press that is still live lost its lift.
				abandon()

				// A press during a slide catches the track where it is.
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
				if (press.current || !canPress(event)) return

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
