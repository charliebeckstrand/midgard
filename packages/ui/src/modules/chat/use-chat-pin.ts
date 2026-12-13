'use client'

import type { RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { ChatPinEvent } from './engine/chat-pin'
import { INITIAL_PIN, transitionPin } from './engine/chat-pin'

/**
 * How near the end, in pixels, the scroller counts as at its end. It is the
 * default `scrollEndThreshold` of virtual-core, so the pin and the end anchor of
 * the window agree. @internal
 */
const END_THRESHOLD = 1

/** Whether the scroll of `element` is at its end. A missing element counts as at its end. @internal */
export function isAtEnd(element: HTMLElement | null): boolean {
	if (!element) return true

	return element.scrollHeight - element.clientHeight - element.scrollTop <= END_THRESHOLD
}

/**
 * Calls `read` at each input of the reader that moves the scroll of
 * `element`, or is about to: a wheel toward the start, a touch drag, a key,
 * or a press on the scrollbar. A trackpad sends wheel events toward the end
 * after the scroll stops there. These events move nothing, and no scroll
 * event clears them, so only a wheel toward the start counts. A press on the
 * scroll itself, not on a row, is a press on the scrollbar.
 *
 * @returns The call that removes the listeners.
 * @internal
 */
export function listenToReader(element: HTMLElement, read: () => void): () => void {
	const wheel = (event: WheelEvent) => {
		if (event.deltaY < 0) read()
	}

	const press = (event: PointerEvent) => {
		if (event.target === element) read()
	}

	element.addEventListener('wheel', wheel, { passive: true })
	element.addEventListener('touchmove', read, { passive: true })
	element.addEventListener('keydown', read)
	element.addEventListener('pointerdown', press)

	return () => {
		element.removeEventListener('wheel', wheel)
		element.removeEventListener('touchmove', read)
		element.removeEventListener('keydown', read)
		element.removeEventListener('pointerdown', press)
	}
}

/** Options for {@link useChatPin}. @internal */
type ChatPinOptions = {
	/**
	 * The scroll element, such as a transcript or the scroll region of an
	 * activity log. The hook reads it in its effects, after the layout effects
	 * of the caller, so a caller can find it in a layout effect.
	 */
	containerRef: RefObject<HTMLElement | null>
	/** The element that holds the rows and the spacers. Its resize moves the end. */
	contentRef: RefObject<HTMLElement | null>
	/** Scrolls to the end of the newest row: a jump with no behavior, else with the behavior. */
	goToEnd: (behavior?: 'auto' | 'smooth') => void
}

/**
 * The pin of a chat scroller: whether it follows its end. The rules are
 * {@link transitionPin}. This hook reads the DOM, sends each event to the
 * rules, and runs the scroll that each transition returns. The state has one
 * writer, `send`, which also gives `pinned` to the render. A glide is smooth,
 * and it jumps when the reader asks for reduced motion.
 *
 * ChatTranscript owns its scroller. A ChatActivity in a scroll region gives
 * the scroller of the region, which holds other content too.
 *
 * @returns `pinned`; `open`, to call once when the scroller first has rows,
 *   with the distance of the reader from the end at the mount, or with none
 *   to open where the reader is; `arrive`, to
 *   call when new rows come at the end; and `goToNewest`, for the button that
 *   goes to the newest message.
 * @internal
 */
export function useChatPin({ containerRef, contentRef, goToEnd }: ChatPinOptions) {
	const readReducedMotion = usePrefersReducedMotionReader()

	const state = useRef(INITIAL_PIN)

	const [pinned, setPinned] = useState(INITIAL_PIN.pinned)

	const scrollToEnd = useStableEvent(goToEnd)

	const send = useStableEvent((event: ChatPinEvent) => {
		const transition = transitionPin(state.current, event)

		state.current = transition.state

		setPinned(transition.state.pinned)

		if (transition.scroll === 'jump') scrollToEnd()
		else if (transition.scroll === 'glide') scrollToEnd(readReducedMotion() ? 'auto' : 'smooth')
	})

	// Each scroll, and the input of the reader (`listenToReader`).
	useEffect(() => {
		const element = containerRef.current

		if (!element) return

		const scroll = () => send({ type: 'scroll', top: element.scrollTop, atEnd: isAtEnd(element) })

		element.addEventListener('scroll', scroll, { passive: true })

		const stop = listenToReader(element, () => send({ type: 'read' }))

		return () => {
			element.removeEventListener('scroll', scroll)

			stop()
		}
	}, [containerRef, send])

	// A row that grows, a window that changes its spacers, and a viewport that
	// changes its height all move the end with no `scroll` event.
	useEffect(() => {
		const element = containerRef.current

		const content = contentRef.current

		if (!element || !content) return

		const observer = new ResizeObserver(() =>
			send({ type: 'settle', atEnd: isAtEnd(containerRef.current) }),
		)

		observer.observe(element)

		observer.observe(content)

		return () => observer.disconnect()
	}, [containerRef, contentRef, send])

	// The browser reports the first move at the next frame. A scroll of the
	// reader before then is measured from here, not from the top. With no
	// `fromEnd`, the pin opens where the reader is, and moves nothing.
	const open = useStableEvent((fromEnd?: number) => {
		const element = containerRef.current

		if (fromEnd !== undefined && fromEnd <= END_THRESHOLD) scrollToEnd()
		else if (fromEnd !== undefined && element) {
			element.scrollTop = element.scrollHeight - element.clientHeight - fromEnd
		}

		send({ type: 'open', top: element?.scrollTop ?? 0, atEnd: isAtEnd(element) })
	})

	const arrive = useStableEvent((sent: boolean) =>
		send({
			type: 'arrive',
			sent,
			atEnd: isAtEnd(containerRef.current),
			smooth: !readReducedMotion(),
		}),
	)

	const goToNewest = useStableEvent(() =>
		send({ type: 'newest', atEnd: isAtEnd(containerRef.current), smooth: !readReducedMotion() }),
	)

	return { pinned, open, arrive, goToNewest }
}
