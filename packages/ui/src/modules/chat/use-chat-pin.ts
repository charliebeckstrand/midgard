'use client'

import type { RefObject } from 'react'
import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotionReader } from '../../hooks/use-prefers-reduced-motion'
import { useStableEvent } from '../../hooks/use-stable-event'
import type { ChatPinEvent } from './engine/chat-pin'
import { INITIAL_PIN, transitionPin } from './engine/chat-pin'
import { listenToDragPastTop } from './listen-to-drag-past-top'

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
 * a press on the scrollbar, a press of the middle button, or a drag past the
 * top edge. A trackpad sends wheel events toward the end after the scroll
 * stops there. These events move nothing, and no scroll event clears them, so
 * only a wheel toward the start counts. A press on the scroll itself, not on a
 * row, is a press on the scrollbar.
 *
 * The last two are scrolls that the browser makes itself. A press of the middle button
 * can start a scroll that follows the pointer. A drag from a row, such as a
 * selection of text, scrolls toward the start while the pointer is above the
 * element. A press of the main button on a row does not count, because it
 * scrolls nothing. A drag that stays below the top edge does not count, and nor
 * does a press of the middle button on a link, which opens the link.
 *
 * @returns The call that removes the listeners.
 * @internal
 */
export function listenToReader(element: HTMLElement, read: () => void): () => void {
	const wheel = (event: WheelEvent) => {
		if (event.deltaY < 0) read()
	}

	const press = (event: PointerEvent) => {
		const { target, button } = event

		const onLink = target instanceof Element && target.closest('a[href]') !== null

		if (target === element || (button === 1 && !onLink)) read()
	}

	const listeners = new AbortController()

	const { signal } = listeners

	element.addEventListener('wheel', wheel, { passive: true, signal })
	element.addEventListener('touchmove', read, { passive: true, signal })
	element.addEventListener('keydown', read, { signal })
	element.addEventListener('pointerdown', press, { signal })

	listenToDragPastTop(element, read, signal)

	return () => listeners.abort()
}

/** Options for {@link useChatPin}. @internal */
type ChatPinOptions = {
	/**
	 * The scroll element, such as a transcript or the scroll region of an
	 * activity log. The hook first reads it at `open`, so a caller can find it
	 * in the layout effect that opens the pin.
	 */
	containerRef: RefObject<HTMLElement | null>
	/** The element that holds the rows and the spacers. Its resize moves the end. */
	contentRef: RefObject<HTMLElement | null>
	/** Scrolls to the end of the newest row: a jump with no behavior, else with the behavior. */
	goToEnd: (behavior?: 'auto' | 'smooth') => void
	/** Runs at each input of the reader (`listenToReader`), such as to end a glide that runs. */
	onRead?: () => void
}

/**
 * The pin of a chat scroller: whether it follows its end. The rules are
 * {@link transitionPin}. This hook reads the DOM, sends each event to the
 * rules, and runs the scroll that each transition returns. The state has one
 * writer, `send`, which also gives `pinned` to the render. A glide is smooth,
 * and it jumps when the reader asks for reduced motion.
 *
 * The pin listens to the scroller from its `open`. Before that, it follows
 * nothing, so a scroller that waits for its first rows does not move.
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
export function useChatPin({ containerRef, contentRef, goToEnd, onRead }: ChatPinOptions) {
	const readReducedMotion = usePrefersReducedMotionReader()

	const state = useRef(INITIAL_PIN)

	const [pinned, setPinned] = useState(INITIAL_PIN.pinned)

	const [opened, setOpened] = useState(false)

	const scrollToEnd = useStableEvent(goToEnd)

	const send = useStableEvent((event: ChatPinEvent) => {
		const transition = transitionPin(state.current, event)

		state.current = transition.state

		setPinned(transition.state.pinned)

		if (transition.scroll === 'jump') scrollToEnd()
		else if (transition.scroll === 'glide') scrollToEnd(readReducedMotion() ? 'auto' : 'smooth')
	})

	const read = useStableEvent(() => {
		onRead?.()

		send({ type: 'read' })
	})

	// Each scroll, and the input of the reader (`listenToReader`).
	useEffect(() => {
		const element = containerRef.current

		if (!opened || !element) return

		const scroll = () => send({ type: 'scroll', top: element.scrollTop, atEnd: isAtEnd(element) })

		element.addEventListener('scroll', scroll, { passive: true })

		const stop = listenToReader(element, read)

		return () => {
			element.removeEventListener('scroll', scroll)

			stop()
		}
	}, [opened, containerRef, send, read])

	// A row that grows, a window that changes its spacers, and a viewport that
	// changes its height all move the end with no `scroll` event.
	useEffect(() => {
		const element = containerRef.current

		const content = contentRef.current

		if (!opened || !element || !content) return

		const observer = new ResizeObserver(() =>
			send({ type: 'settle', atEnd: isAtEnd(containerRef.current) }),
		)

		observer.observe(element)

		observer.observe(content)

		return () => observer.disconnect()
	}, [opened, containerRef, contentRef, send])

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

		setOpened(true)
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
