'use client'

import type { RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { findRegionScroller } from '../../primitives/virtual/context'
import type { ChatActivityEvent } from './engine/chat-activity'
import { isAtEnd, listenToReader, useChatPin } from './use-chat-pin'

/**
 * Glides the scroller to its end, and moves the glide with the end while it
 * runs: a resize of `content` or of the scroller aims it at the new end. The pin of the chat
 * expects this, as the virtualizer of a transcript moves its glide. The glide
 * ends when the scroller reaches its end, or at an input of the reader by the
 * rule of the pin (`listenToReader`), so the glide and the pin agree on who
 * moves the scroll.
 *
 * @returns The call that ends the glide.
 * @internal
 */
function glideToEnd(scroller: HTMLElement, content: HTMLElement): () => void {
	const aim = () => scroller.scrollTo({ top: scroller.scrollHeight, behavior: 'smooth' })

	const observer = new ResizeObserver(aim)

	const end = () => {
		observer.disconnect()

		scroller.removeEventListener('scroll', landed)

		stopListen()
	}

	function landed() {
		if (isAtEnd(scroller)) end()
	}

	const stopListen = listenToReader(scroller, end)

	observer.observe(content)

	observer.observe(scroller)

	scroller.addEventListener('scroll', landed, { passive: true })

	aim()

	return end
}

/**
 * Keeps the newest event of a live `ChatActivity` in view while the reader
 * is at the end of its scroll region, by the pin of the chat (`useChatPin`).
 *
 * @remarks
 * The scroller is that of the nearest scroll region, such as the body of a
 * sheet (`findRegionScroller`). The log does not own it, because the content
 * above the log scrolls with it, so the end of the scroller is the end that
 * the pin holds. A log outside a scroll region never scrolls the page.
 *
 * A glide to the end follows the end while it runs, so a row that grows
 * during the glide does not leave the log short of its end.
 *
 * When the log first has events, at the mount or later, the pin opens where
 * the reader is, and moves nothing: a reader who opens a sheet at its start
 * stays there. The pin follows a new
 * last event only while it is pinned, and only a scroll of the reader toward
 * the start releases it. A reader who scrolls back to the end pins it again.
 * The region of a mounted log does not change, so the hook finds its scroller
 * once.
 *
 * @param enabled - Whether the log is in a scroll region.
 * @param events - The events of the log, in order.
 * @param logRef - The element that holds the items. Its resize moves the end.
 * @internal
 */
export function useChatActivityFollow({
	enabled,
	events,
	logRef,
}: {
	enabled: boolean
	events: readonly ChatActivityEvent[]
	logRef: RefObject<HTMLElement | null>
}): void {
	const scrollerRef = useRef<HTMLElement | null>(null)

	// Ends the glide that runs, if one runs.
	const endGlide = useRef<(() => void) | null>(null)

	const pin = useChatPin({
		containerRef: scrollerRef,
		contentRef: logRef,
		goToEnd: (behavior) => {
			const scroller = scrollerRef.current

			const content = logRef.current

			endGlide.current?.()

			endGlide.current = null

			if (!scroller || !content) return

			if (behavior === 'smooth') endGlide.current = glideToEnd(scroller, content)
			else scroller.scrollTo({ top: scroller.scrollHeight, behavior })
		},
	})

	useEffect(() => () => endGlide.current?.(), [])

	const last = events.at(-1)?.id

	// The id of the last event at the last commit, or null before the pin opens.
	const shown = useRef<string | undefined | null>(null)

	// A layout effect, so that the pin opens before its own effects attach.
	useLayoutEffect(() => {
		if (shown.current !== null) {
			if (last !== shown.current) pin.arrive(false)

			shown.current = last

			return
		}

		// The pin opens when the log first has events, as a transcript does, so a
		// history that loads after the mount is not an arrival.
		const scroller = enabled && last !== undefined ? findRegionScroller(logRef.current) : null

		if (!scroller) return

		scrollerRef.current = scroller

		shown.current = last

		pin.open()
	})
}
