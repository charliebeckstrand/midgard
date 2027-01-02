import { useEffect, useRef, useState } from 'react'
import type { Track } from '../../types'

/** The space above the tracks of a record that the reader goes to, in px, so that the fade does not cover them. */
const FADED = 76

/** The part at the top of the list that does not count, in px. Most of it is under the fade. */
const PASSED = 96

/** The start of the tracks of each record, in px from the top of the list. */
const getStarts = (list: HTMLElement) =>
	[...list.querySelectorAll<HTMLElement>('[data-disc]')].map(({ offsetTop }) => offsetTop)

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
 * go to those of another one. A record that the reader goes to counts until the list moves away
 * from its tracks, because a list that ends, or that does not scroll, cannot bring them to the top.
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

	/** Where the scroll to the picked record ends, and how far the list is from there. */
	const goal = useRef({ top: 0, distance: 0 })

	const [shown, setShown] = useState(tracks)

	if (shown !== tracks) {
		setShown(tracks)

		setPicked(null)
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: other tracks have other boxes
	useEffect(() => {
		if (!list || count < 2) return

		const read = () => setReached(readReached(list))

		const handleScroll = () => {
			read()

			const { top, distance } = goal.current

			const next = Math.abs(list.scrollTop - top)

			// The scroll to the record comes nearer in each frame. Less than 1 px is a rounding.
			if (next > distance + 1) setPicked(null)

			goal.current.distance = next
		}

		const observer = new ResizeObserver(read)

		observer.observe(list)

		for (const part of list.children) observer.observe(part)

		list.addEventListener('scroll', handleScroll, { passive: true })

		return () => {
			observer.disconnect()

			list.removeEventListener('scroll', handleScroll)
		}
	}, [list, count, tracks])

	return {
		inView: Math.min(picked ?? reached, count - 1),
		/** Goes to the tracks of the record at `index`. */
		goTo: (index: number) => {
			if (!list) return

			const start = (getStarts(list)[index] ?? 0) - FADED

			const top = Math.max(0, Math.min(start, list.scrollHeight - list.clientHeight))

			goal.current = { top, distance: Math.abs(list.scrollTop - top) }

			setPicked(index)

			list.scrollTop = top
		},
	}
}
