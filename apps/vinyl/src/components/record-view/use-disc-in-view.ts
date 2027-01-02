import { useEffect, useState } from 'react'

/** The space above the tracks of a record that the reader goes to, in px, so that the fade does not cover them. */
const FADED = 76

/** The part at the top of the list that does not count, in px. Most of it is under the fade. */
const PASSED = 96

/** The events of a reader who moves the list. A press on the scrollbar is one of them. */
const MOVES = ['wheel', 'pointerdown', 'keydown'] as const

/** The start of the tracks of each record, in px from the top of the list. */
const getStarts = (list: HTMLElement) =>
	[...list.querySelectorAll<HTMLElement>('[data-disc]')].map(({ offsetTop }) => offsetTop)

/**
 * The index of the record that the reader has reached.
 *
 * The line that the tracks pass is at the top of the list. The tracks at the end of the list
 * cannot come up to it, so over the last screen of the scroll the line goes down to the bottom.
 */
function reachedDisc(list: HTMLElement): number {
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
 * go to those of another one. A record that the reader goes to counts until they move the list,
 * because a list that ends, or that does not scroll, cannot bring its tracks to the top.
 *
 * @param list - The scroll area, or `null` before it mounts. Each record in it is a `data-disc` with its index.
 * @param count - How many records the list has.
 */
export function useDiscInView(list: HTMLElement | null, count: number) {
	const [reached, setReached] = useState(0)

	const [picked, setPicked] = useState<number | null>(null)

	useEffect(() => {
		if (!list || count < 2) return

		const read = () => setReached(reachedDisc(list))

		const release = () => setPicked(null)

		read()

		list.addEventListener('scroll', read, { passive: true })

		for (const move of MOVES) list.addEventListener(move, release, { passive: true })

		return () => {
			list.removeEventListener('scroll', read)

			for (const move of MOVES) list.removeEventListener(move, release)
		}
	}, [list, count])

	return {
		// Another pressing can have fewer records.
		inView: Math.min(picked ?? reached, count - 1),
		/** Goes to the tracks of the record at `index`. */
		goTo: (index: number) => {
			if (!list) return

			setPicked(index)

			list.scrollTop = (getStarts(list)[index] ?? 0) - FADED
		},
	}
}
