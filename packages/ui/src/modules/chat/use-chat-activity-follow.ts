'use client'

import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { findRegionScroller } from '../../primitives/virtual/context'
import type { ChatActivityEvent } from './engine/chat-activity'
import { useChatPin } from './use-chat-pin'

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
 * At the mount, the pin opens where the reader is, and moves nothing: a
 * reader who opens a sheet at its start stays there. The pin follows a new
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

	const pin = useChatPin({
		containerRef: scrollerRef,
		contentRef: logRef,
		goToEnd: (behavior) => {
			const scroller = scrollerRef.current

			scroller?.scrollTo({ top: scroller.scrollHeight, behavior })
		},
	})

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

		const scroller = enabled ? findRegionScroller(logRef.current) : null

		if (!scroller) return

		scrollerRef.current = scroller

		shown.current = last

		pin.open(scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop)
	})
}
