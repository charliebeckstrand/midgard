'use client'

import type { SpringOptions } from 'motion'
import { spring } from 'motion'
import type { RefCallback, RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react'
import { flushSync } from 'react-dom'
import type { AxisGate } from '../primitives/touch/touch-axis-intent'
import { createAxisGate } from '../primitives/touch/touch-axis-intent'
import type { DimSwipe } from '../utilities/dim-swipe'
import { usePrefersReducedMotionReader } from './use-prefers-reduced-motion'
import { useStableEvent } from './use-stable-event'

/**
 * How far back a release reads the speed of the finger, in milliseconds. iOS
 * reports a lift on the spot of the last move, so the last move alone reads a
 * flick as still. A finger that rests for this time before the lift has no speed.
 */
const TRAIL = 80

/**
 * How long a released panel coasts, in milliseconds: the distance that it goes
 * on for each px per ms of its speed. It is the normal deceleration rate of a
 * scroll view of iOS (0.998 for each millisecond).
 */
const COAST = 499

/** The share of the panel that must be off the screen where the coast ends, for a release to close it. */
const CLOSED = 0.5

/**
 * How far past the edge a throw aims, as a share of the distance to the edge. A
 * spring that aims at the edge slows into it, and the panel creeps over its last
 * pixels. The throw ends where the panel crosses the edge.
 */
const LEAD = 0.25

/** The distance from its rest, in px, at which a return ends. The rest of the spring is too slow and too small to see. */
const HOME = 0.5

/** The time between two keyframes of a travel, in milliseconds. */
const STEP = 1000 / 120

/** The touch rules (`touch-action`) that give a pan down to the browser. */
const PANS_DOWN = /auto|manipulation|pan-(?:y|down)/

/** One sample of a swipe: the place of the finger in client px, and the time of its event. */
type Sample = { at: number; time: number }

/** The one finger that a swipe follows. */
type Press = {
	id: number
	gate: AxisGate
	/** How far the panel was below its rest when the finger landed: 0 at rest, more when it took a return. */
	caught: number
	/** The place of the finger where the panel is at rest, or `null` before the swipe starts. */
	from: number | null
	trail: Sample[]
}

/** The speed of the finger at the lift, in px per ms, over the last {@link TRAIL} of `trail`. @internal */
export function releaseSpeed(trail: readonly Sample[], time: number): number {
	const recent = trail.filter((sample) => time - sample.time <= TRAIL)

	const first = recent[0]

	const last = recent.at(-1)

	if (!first || !last || last.time <= first.time) return 0

	return (last.at - first.at) / (last.time - first.time)
}

/**
 * Whether a panel of `height` that a finger releases at `offset` px from its
 * rest, at `speed` px per ms, closes. The release closes the panel when the
 * panel comes to rest more than half off the screen. Thus a short flick closes
 * it, and a finger that turns back up before the lift keeps it open.
 *
 * @internal
 */
export function closesAt(offset: number, speed: number, height: number): boolean {
	return offset + speed * COAST > height * CLOSED
}

/** The distance that `panel` paints below its rest, in px, also during a return. It reads the computed style. */
function readOffset(panel: HTMLElement): number {
	const [, y] = getComputedStyle(panel).translate.split(' ')

	return y === undefined ? 0 : Number.parseFloat(y)
}

/**
 * The places of a spring that moves a panel from `from` to `to` px below its
 * rest, one for each {@link STEP}. It starts at `velocity` px per second, and it
 * ends where it passes `end`, or within {@link HOME} of its rest.
 */
function buildTravel(
	options: SpringOptions,
	{ from, to, end, velocity }: { from: number; to: number; end: number; velocity: number },
): number[] {
	const generator = spring({ ...options, keyframes: [from, to], velocity })

	const offsets: number[] = []

	for (let ended = false; !ended; ) {
		const { value, done } = generator.next(offsets.length * STEP)

		ended = done || (to > from ? value >= end : value <= HOME)

		// A panel does not go above its rest.
		offsets.push(ended ? end : Math.max(0, value))
	}

	return offsets
}

/** Holds `panel` at `offset` px below its rest. */
function hold(panel: HTMLElement, offset: number) {
	panel.style.translate = `0 ${offset}px`
}

/** The share of the dim behind a panel of `height` that stays with the panel `offset` px below its rest. */
function dimShare(offset: number, height: number): number {
	return height > 0 ? Math.max(0, 1 - offset / height) : 1
}

/** The elements from `target` up to `panel`, without `panel`. */
function partsUnder(target: Element, panel: HTMLElement): Element[] {
	const parts: Element[] = []

	for (let node: Element | null = target; node && node !== panel; node = node.parentElement) {
		parts.push(node)
	}

	return parts
}

/**
 * Whether one of `parts` gives no vertical pan to the browser, such as a map, a
 * drag grip, or a signature. The part reads the finger itself.
 */
function takesDrag(parts: readonly Element[]): boolean {
	return parts.some((part) => !PANS_DOWN.test(getComputedStyle(part).touchAction))
}

/**
 * Whether a swipe down on `parts` of a panel at rest is for them:
 *
 * - A scroller that is not at its top. The swipe scrolls it.
 * - The field that has the focus. The swipe moves its caret or its selection.
 * - A panel that holds selected text. The swipe can drag a handle of the selection.
 */
function keepsSwipe(parts: readonly Element[], panel: HTMLElement): boolean {
	const { activeElement } = panel.ownerDocument

	if (
		activeElement?.matches('input, textarea, [contenteditable]') &&
		parts.includes(activeElement)
	) {
		return true
	}

	const selection = panel.ownerDocument.getSelection()

	if (selection?.type === 'Range' && panel.contains(selection.anchorNode)) return true

	return parts.some((part) => part.scrollTop > 0)
}

/**
 * What a move means to a press that is not a swipe yet: `wait` inside the slop
 * of a tap, `start` for a swipe, and `leave` for a move that is not for the
 * panel. The part under the finger can take the move, a scroll can run, or the
 * finger can go to a side. It can also go up as far as the panel is off its
 * rest. The panel is then home, and the move scrolls. A move that is for the
 * panel is canceled from the first one.
 */
function readMove(
	{ gate, caught }: Press,
	touch: Touch,
	event: TouchEvent,
): 'wait' | 'start' | 'leave' {
	if (event.defaultPrevented || !event.cancelable) return 'leave'

	const intent = gate.read({ x: touch.clientX, y: touch.clientY })

	const travel = touch.clientY - gate.origin.y

	const moves = Math.abs(travel) > Math.abs(touch.clientX - gate.origin.x) && caught + travel > 0

	if (moves) event.preventDefault()

	if (intent === 'press') return 'wait'

	return moves ? 'start' : 'leave'
}

/** The motion of a panel that a swipe released, and of the dim behind it. @internal */
export type PanelSwipeMotion = {
	/** The return of a panel that stays open. */
	back: SpringOptions
	/** The travel of a panel that closes, from where the finger let it go. */
	away: SpringOptions
	/** The time in ms of the fade of the dim behind a panel that does not travel, as under reduced motion. */
	fade: number
}

/** What {@link usePanelSwipe} hands back. @internal */
export type PanelSwipe = {
	/** Goes on the panel. */
	ref: RefCallback<HTMLDivElement>
	/**
	 * The exit of a panel that is off its rest, or `null` for a panel at rest. Read
	 * it as the exit starts. The hook moves the panel the rest of the way itself.
	 * The exit keeps the panel in the page for that time, and moves it by one pixel,
	 * because Motion ends an exit that moves nothing at once.
	 */
	exit: () => { transform: string[]; transition: { duration: number } } | null
}

/**
 * Swipes a panel that is docked to the bottom edge down to close it.
 *
 * The panel follows one finger from any part of it that does not keep the swipe
 * ({@link takesDrag}, {@link keepsSwipe}). On a panel at rest, a swipe starts only
 * on a move down past the slop of a tap. The panel then starts from its rest, so
 * it does not jump by the slop. It does not go above its rest. A mouse and a pen
 * that hovers do not swipe.
 *
 * The position is the `translate` of the panel, which no other code writes:
 * Motion writes `transform`, and the height hooks write `height`. A move of the
 * finger writes it to the element and renders nothing. Both travels after the
 * release run in the animation engine of the browser. Thus they keep their
 * frames while React renders the close, or a question before it.
 *
 * The dim behind the panel gets lighter as the panel goes down, and it is clear
 * where the panel is off its edge. It has the travels of the panel too.
 *
 * A release throws the panel off the edge, and asks for the close through
 * `onDismiss` when the browser has started that travel. The panel thus does not
 * stop under the lifted finger for the time of a render. The hook starts a
 * transition with the ask, and reads a refusal when that transition commits. An
 * owner can answer in a transition of its own, as a router that holds the open
 * state in the address does. That answer is in the same commit, so the throw goes
 * on until then, and no finger takes the panel. When the panel is still open,
 * because a check asks the reader first or the owner refuses, the panel springs
 * back. A finger that lands during the return takes the panel where it is. A tap
 * then still presses the control under the finger. A swipe up scrolls when its
 * first moves bring the panel home. A longer one brings the panel to its rest,
 * and the next swipe scrolls.
 *
 * The `touchmove` listener is native and not passive, and it is on the panel
 * before a finger lands. A browser decides at the start of a touch whether a
 * listener can cancel its scroll. The swipe cancels each move down from the
 * first one, because a scroll that iOS starts sends no more moves that a page
 * can cancel.
 *
 * @param open - Whether the panel is open.
 * @param onDismiss - Asks the owner to close the panel.
 * @param motion - The two travels and the fade. The kata of the panel states them.
 * @param dimSwipeRef - The swipe of the dim behind the panel. It holds `null` with no dim.
 * @internal
 */
export function usePanelSwipe(
	open: boolean,
	onDismiss: () => void,
	{ back, away, fade }: PanelSwipeMotion,
	dimSwipeRef: RefObject<DimSwipe | null>,
): PanelSwipe {
	// State, because the panel mounts in a portal, on a later commit than the open.
	const [panel, setPanel] = useState<HTMLDivElement | null>(null)

	// The travel of the panel: the return to its rest, or the throw off its edge. A
	// return leaves at its end. A throw stays, because an open can still give the
	// panel back.
	const running = useRef<{ animation: Animation; thrown: boolean } | null>(null)

	const speed = useRef(0)

	// The transition of the last ask. It ends in the commit of the answer, or later
	// while another transition of the page waits.
	const [asking, startAsk] = useTransition()

	// Whether the owner has a close to answer. A close is the answer, also while
	// `asking` stays.
	const asked = useRef(false)

	const readReducedMotion = usePrefersReducedMotionReader()

	const isOpen = useStableEvent(() => open)

	const dismiss = useStableEvent(onDismiss)

	/** Holds the panel and the dim behind it at `offset` px below the rest of the panel. */
	const place = useStableEvent((node: HTMLElement, offset: number) => {
		hold(node, offset)

		dimSwipeRef.current?.hold(dimShare(offset, node.offsetHeight))
	})

	/**
	 * Whether a swipe or a travel holds the panel, also at its rest. The travels ask
	 * first, so a panel that no finger moved reads no style.
	 */
	const isHeld = useStableEvent(
		(node: HTMLElement) => running.current !== null || node.style.translate !== '',
	)

	/** Fades the dim to `share` from the place of the panel, for a panel that does not travel. */
	const fadeDim = useStableEvent((node: HTMLElement, from: number, share: number) => {
		dimSwipeRef.current?.travel([dimShare(from, node.offsetHeight), share], fade)
	})

	/** Stops a travel where it paints now, and gives that offset. */
	const settle = useStableEvent((node: HTMLElement) => {
		const offset = readOffset(node)

		running.current?.animation.cancel()

		running.current = null

		place(node, offset)

		return offset
	})

	/**
	 * Runs the panel through `offsets`, and the dim with it. The inline position is
	 * the end of the travel, so the panel stays there.
	 */
	const run = useStableEvent((node: HTMLElement, offsets: number[], thrown: boolean) => {
		const duration = (offsets.length - 1) * STEP

		const height = node.offsetHeight

		dimSwipeRef.current?.travel(
			offsets.map((offset) => dimShare(offset, height)),
			duration,
		)

		const travel = {
			animation: node.animate(
				offsets.map((offset) => ({ translate: `0 ${offset}px` })),
				{ duration },
			),
			thrown,
		}

		running.current = travel

		if (thrown) return

		travel.animation.onfinish = () => {
			if (running.current === travel) running.current = null
		}
	})

	/** Takes the panel from where it is to its rest, from the speed of the release. */
	const giveBack = useStableEvent((node: HTMLElement) => {
		if (!isHeld(node)) return

		const from = settle(node)

		const velocity = speed.current * 1000

		speed.current = 0

		node.style.translate = ''

		if (from > 0 && !readReducedMotion()) {
			run(node, buildTravel(back, { from, to: 0, end: 0, velocity }), false)
		} else {
			fadeDim(node, from, 1)
		}
	})

	/** Takes a panel that is off its rest the rest of the way off its edge. */
	const throwAway = useStableEvent((node: HTMLElement) => {
		if (!isHeld(node)) return

		const from = settle(node)

		if (from === 0 || readReducedMotion()) {
			fadeDim(node, from, 0)

			return
		}

		const end = Math.max(from, node.offsetHeight)

		const to = end + (end - from) * LEAD

		const velocity = Math.max(0, speed.current) * 1000

		hold(node, end)

		run(node, buildTravel(away, { from, to, end, velocity }), true)
	})

	// A close by another way, such as Escape during a swipe, throws the panel from
	// where it is. An open during the exit gives the panel back.
	useLayoutEffect(() => {
		if (!panel) return

		if (open) {
			giveBack(panel)

			return
		}

		asked.current = false

		if (!running.current?.thrown) throwAway(panel)

		speed.current = 0
	}, [open, panel, giveBack, throwAway])

	// An owner that keeps the panel open gives it back too. An owner can close from
	// a layout effect of the commit of its answer. React runs that close before the
	// microtask.
	useLayoutEffect(() => {
		if (!panel || asking) return

		queueMicrotask(() => {
			if (!asked.current) return

			asked.current = false

			giveBack(panel)
		})
	}, [asking, panel, giveBack])

	useEffect(() => {
		if (!panel) return

		const node = panel

		let press: Press | null = null

		// Holds the listeners on the element where the finger landed.
		let landed: AbortController | null = null

		function findTouch(touches: TouchList) {
			return Array.from(touches).find((touch) => touch.identifier === press?.id)
		}

		/**
		 * Asks for the close. The call is beside the transition and not in it, so an
		 * owner that sets its state directly closes in the flush, and does not wait for
		 * other transitions of the page. React puts the transitions of one event in one
		 * commit, so a transition of the owner still ends with `asking`.
		 */
		function ask() {
			if (!isOpen() || !node.isConnected) return

			asked.current = true

			flushSync(() => {
				startAsk(() => {})

				dismiss()
			})
		}

		/** Ends the press, and its listeners on the element under the finger. */
		function drop() {
			press = null

			landed?.abort()

			node.removeAttribute('data-swiping')
		}

		/** Ends a press that is not a swipe. A panel that the finger took goes on to its rest. */
		function leave() {
			drop()

			if (isOpen()) giveBack(node)
		}

		function release(closes: boolean) {
			drop()

			if (!closes) {
				giveBack(node)

				return
			}

			// Under reduced motion, the panel has no travel. It stays under the lifted
			// finger until the answer, which then starts the one fade of the dim.
			if (!readReducedMotion()) throwAway(node)

			// The browser runs the throw before React renders the close, so a long
			// render does not hold the panel under the lifted finger. A finger that
			// takes the panel back first cancels the throw, and asks for no close.
			if (running.current) running.current.animation.ready.then(ask, () => {})
			else ask()
		}

		/** Whether the finger that lands with `event` can swipe the panel: it is the only one, and no part keeps it. */
		function canSwipe(event: TouchEvent) {
			if (event.touches.length !== 1 || !isOpen() || asked.current) return false

			const parts = partsUnder(event.target as Element, node)

			return !takesDrag(parts) && (running.current !== null || !keepsSwipe(parts, node))
		}

		/**
		 * Follows the finger also after React removes the element where it landed. A
		 * touch keeps that element as its target, so its events then do not reach the panel.
		 */
		function follow(target: Element) {
			landed = new AbortController()

			const { signal } = landed

			const orphan = (listener: (event: TouchEvent) => void) => (event: Event) => {
				if (!node.contains(target)) listener(event as TouchEvent)
			}

			target.addEventListener('touchmove', orphan(onTouchMove), { passive: false, signal })

			target.addEventListener('touchend', orphan(onTouchEnd), { passive: false, signal })

			target.addEventListener('touchcancel', orphan(onTouchCancel), { passive: true, signal })
		}

		function onTouchStart(event: TouchEvent) {
			const [touch] = event.changedTouches

			if (press) {
				// A second finger before the swipe starts is a pinch.
				if (press.from === null) leave()

				return
			}

			if (!touch || !canSwipe(event)) return

			const { clientX, clientY, identifier } = touch

			const gate = createAxisGate(
				{ clientX, clientY, pointerType: 'touch', pointerId: identifier },
				'vertical',
			)

			press = { id: identifier, gate, caught: 0, from: null, trail: [] }

			follow(event.target as Element)

			if (running.current) press.caught = settle(node)
		}

		/** Whether `held` swipes the panel with this move. It drops a press that is not for the panel. */
		function swipes(held: Press, touch: Touch, event: TouchEvent) {
			if (held.from !== null) return true

			const move = readMove(held, touch, event)

			if (move === 'leave') {
				leave()

				return false
			}

			// A panel that the finger took follows it at once, so it does not wait out the slop.
			const from = held.caught > 0 ? held.gate.origin.y - held.caught : touch.clientY

			if (move === 'start') {
				held.from = from

				node.setAttribute('data-swiping', '')

				return true
			}

			if (held.caught > 0) place(node, Math.max(0, touch.clientY - from))

			return false
		}

		function onTouchMove(event: TouchEvent) {
			const touch = press && findTouch(event.changedTouches)

			if (!press || !touch) return

			// The panel closed under the finger, as by Escape. The exit moves it now.
			if (!isOpen()) {
				drop()

				return
			}

			const held = press

			if (!swipes(held, touch, event) || held.from === null) return

			if (event.cancelable) event.preventDefault()

			held.trail.push({ at: touch.clientY, time: event.timeStamp })

			place(node, Math.max(0, touch.clientY - held.from))
		}

		function onTouchEnd(event: TouchEvent) {
			const touch = press && findTouch(event.changedTouches)

			if (!press || !touch) return

			// A lift inside the slop is a tap, also on a panel that springs back. The page
			// does not cancel it, so the browser clicks the control under the finger.
			if (press.from === null || !isOpen()) {
				leave()

				return
			}

			// The lift of a swipe is not a tap on the control under the finger.
			if (event.cancelable) event.preventDefault()

			const offset = Math.max(0, touch.clientY - press.from)

			speed.current = offset === 0 ? 0 : releaseSpeed(press.trail, event.timeStamp)

			release(closesAt(offset, speed.current, node.offsetHeight))
		}

		function onTouchCancel(event: TouchEvent) {
			if (!press || !findTouch(event.changedTouches)) return

			if (isOpen()) release(false)
			else drop()
		}

		node.addEventListener('touchstart', onTouchStart, { passive: true })

		node.addEventListener('touchmove', onTouchMove, { passive: false })

		node.addEventListener('touchend', onTouchEnd, { passive: false })

		node.addEventListener('touchcancel', onTouchCancel, { passive: true })

		return () => {
			landed?.abort()

			node.removeEventListener('touchstart', onTouchStart)

			node.removeEventListener('touchmove', onTouchMove)

			node.removeEventListener('touchend', onTouchEnd)

			node.removeEventListener('touchcancel', onTouchCancel)
		}
	}, [panel, isOpen, dismiss, place, settle, giveBack, throwAway, readReducedMotion])

	const exit = useStableEvent(() => {
		if (!panel || isOpen()) return null

		// Motion can read the exit in a layout effect of the panel, which runs before the
		// effect above, for a close right after an open. The throw then starts here.
		if (!running.current?.thrown) throwAway(panel)

		if (!running.current?.thrown) return null

		const duration = Number(running.current.animation.effect?.getComputedTiming().duration)

		return {
			transform: ['translateY(0px)', 'translateY(1px)'],
			transition: { duration: duration / 1000 },
		}
	})

	return { ref: setPanel, exit }
}
