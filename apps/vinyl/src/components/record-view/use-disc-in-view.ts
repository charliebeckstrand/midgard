import { useEffect, useRef, useState } from 'react'
import type { Track } from '../../types'

/** The space above the tracks of a record that the reader goes to, in px, so that the fade does not cover them. */
const FADED = 76

/** The part at the top of the list that does not count, in px. Most of it is under the fade. */
const PASSED = 96

/** The start of the tracks of each record, in px from the top of the list. */
const getStarts = (list: HTMLElement) =>
	[...list.querySelectorAll<HTMLElement>('[data-disc]')].map(({ offsetTop }) => offsetTop)

/** The events of the reader on the list that can scroll it. A focus from outside the list scrolls it too. */
const READER_INPUT = ['wheel', 'pointerdown', 'keydown', 'focusin'] as const

/**
 * The index of the record that the reader has reached.
 *
 * The line that the tracks pass is at the top of the list. The tracks at the end of the list
 * cannot come up to it, so over the last screen of the scroll the line goes down to the bottom.
 */
function readReached(list: HTMLElement): number {
	const { scrollTop, scrollHeight, clientHeight } = list

	const end = scrollHeight - clientHeight

	const way = Math.min(end, clientHeight - PASSED)

	const passed = way > 0 ? Math.max(0, 1 - (end - scrollTop) / way) : 0

	const line = scrollTop + PASSED + passed * (clientHeight - PASSED)

	return Math.max(
		0,
		getStarts(list).findLastIndex((start) => start <= line),
	)
}

/**
 * The record whose tracks the reader has in a list with the tracks of each record, and the way to
 * go to those of another one. A record that the reader goes to counts until the reader scrolls the
 * list or the list changes its size, because a list that ends, or that does not scroll, cannot bring
 * its tracks to the top.
 *
 * @param list - The scroll area, or `null` before it mounts. Each record in it is a `data-disc` with its index.
 * @param count - How many records the list has.
 * @param tracks - The tracks in the list. Other tracks start at the record that the list shows.
 */
export function useDiscInView(
	list: HTMLElement | null,
	count: number,
	tracks: readonly Track[] | undefined,
) {
	const [reached, setReached] = useState(0)

	const [picked, setPicked] = useState<number | null>(null)

	/** Whether the next scroll is from the reader, and not from `goTo`. */
	const readerScrolls = useRef(false)

	const [shown, setShown] = useState(tracks)

	if (shown !== tracks) {
		setShown(tracks)

		setPicked(null)
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: other tracks have other boxes
	useEffect(() => {
		if (!list || count < 2) return

		const handleInput = () => {
			readerScrolls.current = true
		}

		const handleScroll = () => {
			setReached(readReached(list))

			if (readerScrolls.current) setPicked(null)
		}

		const handleResize = () => {
			setReached(readReached(list))

			setPicked(null)
		}

		const observer = new ResizeObserver(handleResize)

		observer.observe(list)

		for (const part of list.children) observer.observe(part)

		list.addEventListener('scroll', handleScroll, { passive: true })

		for (const type of READER_INPUT) list.addEventListener(type, handleInput, { passive: true })

		return () => {
			observer.disconnect()

			list.removeEventListener('scroll', handleScroll)

			for (const type of READER_INPUT) list.removeEventListener(type, handleInput)
		}
	}, [list, count, tracks])

	return {
		inView: Math.min(picked ?? reached, count - 1),
		/** Goes to the tracks of the record at `index`. */
		goTo: (index: number) => {
			if (!list) return

			readerScrolls.current = false

			setPicked(index)

			// The browser stops at each end of the list.
			list.scrollTop = (getStarts(list)[index] ?? 0) - FADED
		},
	}
}
