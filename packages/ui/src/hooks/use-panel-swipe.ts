'use client'

import type { RefCallback } from 'react'
import { useEffect, useLayoutEffect, useRef, useState, useTransition } from 'react'
import { flushSync } from 'react-dom'
import type { PanelTravel } from '../primitives/panel/panel-travel'
import type { AxisGate } from '../primitives/touch/touch-axis-intent'
import { createAxisGate } from '../primitives/touch/touch-axis-intent'
import { afterPaint } from '../utilities/motion-clock'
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
	/** The `contextmenu` event of the hold of the finger, or `null` before one. */
	menu: Event | null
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
 * finger can go to a side. A hold of the finger can open a context menu, which
 * then owns the finger. The finger can also go up as far as the panel is off its
 * rest. The panel is then home, and the move scrolls. A move that is for the
 * panel is canceled from the first one.
 */
function readMove(
	{ gate, caught, menu }: Press,
	touch: Touch,
	event: TouchEvent,
): 'wait' | 'start' | 'leave' {
	if (event.defaultPrevented || !event.cancelable) return 'leave'

	// A handler that opens a menu cancels the event, and it runs after the listener of the panel.
	if (menu?.defaultPrevented) return 'leave'

	const intent = gate.read({ x: touch.clientX, y: touch.clientY })

	const travel = touch.clientY - gate.origin.y

	const moves = Math.abs(travel) > Math.abs(touch.clientX - gate.origin.x) && caught + travel > 0

	if (moves) event.preventDefault()

	if (intent === 'press') return 'wait'

	return moves ? 'start' : 'leave'
}

/** Options for {@link usePanelSwipe}. @internal */
type PanelSwipeOptions = {
	/** Whether the panel takes a swipe. */
	enabled: boolean
	/** Whether the panel is open. */
	open: boolean
	/** Asks the checks of the panel. It gives `false` when one holds the close. */
	canDismiss: () => boolean
	/** Asks the owner to close the panel. It gives `false` when a check holds the close. */
	onDismiss: () => boolean
	/** The motion of the panel. */
	travel: PanelTravel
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
 * The hook moves the panel through its `travel`, so a finger, an open, and a close
 * move the one place of the panel, and the dim behind it follows each of them. A
 * move of the finger renders nothing.
 *
 * A release that closes the panel asks the checks of the panel first
 * (`canDismiss`). A check that asks the reader holds the close, and the panel
 * springs back from the finger. With no such check, the release throws the panel off
 * the edge, and asks the owner for the close through `onDismiss` when the panel is
 * gone. The close renders the page and can change its address. In WebKit, that work holds
 * the throw where it is, and the panel then jumps, also when the work starts after the
 * first frame of the throw. So it does not run while the panel moves.
 *
 * The hook starts a transition with the ask, and reads a refusal of the owner when
 * that transition commits. An owner can answer in a transition of its own, as a router
 * that holds the open state in the address does. That answer is in the same commit,
 * so the panel stays off the edge until then, and no finger takes it. When the owner
 * keeps the panel open, the panel springs back.
 *
 * A finger that lands during a travel takes the panel where it is. A tap then still
 * presses the control under the finger. A swipe up scrolls when its first moves
 * bring the panel home. A longer one brings the panel to its rest, and the next
 * swipe scrolls. A finger that opened a context menu with a hold does not swipe.
 *
 * The `touchmove` listener is native and not passive, and it is on the panel
 * before a finger lands. A browser decides at the start of a touch whether a
 * listener can cancel its scroll. The swipe cancels each move down from the
 * first one, because a scroll that iOS starts sends no more moves that a page
 * can cancel.
 *
 * @returns The ref of the panel, or none for a panel that takes no swipe.
 * @internal
 */
export function usePanelSwipe({
	enabled,
	open,
	canDismiss,
	onDismiss,
	travel,
}: PanelSwipeOptions): RefCallback<HTMLDivElement> | undefined {
	// State, because the panel mounts in a portal, on a later commit than the open.
	const [panel, setPanel] = useState<HTMLDivElement | null>(null)

	// The transition of the last ask. It ends in the commit of the answer, or later
	// while another transition of the page waits.
	const [asking, startAsk] = useTransition()

	// Whether the owner has a close to answer. A close is the answer, also while
	// `asking` stays.
	const asked = useRef(false)

	const isOpen = useStableEvent(() => open)

	const passes = useStableEvent(canDismiss)

	const dismiss = useStableEvent(onDismiss)

	/** Gives the panel back when a check or the owner kept it open. A close already answered the ask. */
	const refuse = useStableEvent(() => {
		if (!asked.current) return

		asked.current = false

		travel.go('rest')
	})

	useLayoutEffect(() => {
		if (!open) asked.current = false
	}, [open])

	// An owner that keeps the panel open gives it back. An owner can close from a
	// layout effect of the commit of its answer. React runs that close before the
	// microtask.
	useLayoutEffect(() => {
		if (!asking) queueMicrotask(refuse)
	}, [asking, refuse])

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

			const passed = flushSync(() => {
				startAsk(() => {})

				return dismiss()
			})

			if (!passed) refuse()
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

			if (isOpen() && travel.isAway()) travel.go('rest')
		}

		/**
		 * Lets the panel go at `speed` px per ms. A throw asks for the close when the browser
		 * has painted its end. Before that paint, a strip of the panel is still on the screen.
		 * A finger that takes the panel back first asks for no close.
		 */
		function release(closes: boolean, speed: number) {
			drop()

			if (closes && passes()) travel.go('hidden', speed * 1000, () => afterPaint(ask))
			else travel.go('rest', speed * 1000)
		}

		/** Whether the finger that lands with `event` can swipe the panel: it is the only one, and no part keeps it. */
		function canSwipe(event: TouchEvent) {
			if (event.touches.length !== 1 || !isOpen() || asked.current) return false

			const parts = partsUnder(event.target as Element, node)

			return !takesDrag(parts) && (travel.isMoving() || !keepsSwipe(parts, node))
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

			press = { id: identifier, gate, caught: 0, from: null, menu: null, trail: [] }

			follow(event.target as Element)

			if (!travel.isMoving()) return

			press.caught = travel.grab()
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

			if (held.caught > 0) travel.drag(Math.max(0, touch.clientY - from))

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

			travel.drag(Math.max(0, touch.clientY - held.from))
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

			const speed = offset === 0 ? 0 : releaseSpeed(press.trail, event.timeStamp)

			release(closesAt(offset, speed, node.offsetHeight), speed)
		}

		function onTouchCancel(event: TouchEvent) {
			if (!press || !findTouch(event.changedTouches)) return

			if (isOpen()) release(false, 0)
			else drop()
		}

		function onContextMenu(event: Event) {
			if (press) press.menu = event
		}

		node.addEventListener('contextmenu', onContextMenu)

		node.addEventListener('touchstart', onTouchStart, { passive: true })

		node.addEventListener('touchmove', onTouchMove, { passive: false })

		node.addEventListener('touchend', onTouchEnd, { passive: false })

		node.addEventListener('touchcancel', onTouchCancel, { passive: true })

		return () => {
			landed?.abort()

			node.removeEventListener('contextmenu', onContextMenu)

			node.removeEventListener('touchstart', onTouchStart)

			node.removeEventListener('touchmove', onTouchMove)

			node.removeEventListener('touchend', onTouchEnd)

			node.removeEventListener('touchcancel', onTouchCancel)
		}
	}, [panel, travel, isOpen, passes, dismiss, refuse])

	return enabled ? setPanel : undefined
}
