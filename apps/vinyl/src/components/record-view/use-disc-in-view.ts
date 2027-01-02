import { useEffect, useState } from 'react'

/** The part at the top of the list that does not count, in px. Most of it is under the fade. */
const PASSED = 96

/**
 * The index of the record whose tracks the reader has at the top of a list with the tracks of
 * each record. It stays at the last record when the reader goes past all tracks.
 *
 * @param list - The scroll area, or `null` before it mounts. Each record in it is a `data-disc` with its index.
 * @param count - How many records the list has.
 */
export function useDiscInView(list: HTMLElement | null, count: number): number {
	const [inView, setInView] = useState(0)

	useEffect(() => {
		if (!list || count < 2) return

		const seen = new Set<number>()

		const observer = new IntersectionObserver(
			(entries) => {
				for (const { target, isIntersecting } of entries) {
					const index = Number((target as HTMLElement).dataset.disc)

					if (isIntersecting) seen.add(index)
					else seen.delete(index)
				}

				if (seen.size > 0) setInView(Math.min(...seen))
			},
			{ root: list, rootMargin: `-${PASSED}px 0px 0px` },
		)

		for (const disc of list.querySelectorAll('[data-disc]')) observer.observe(disc)

		return () => observer.disconnect()
	}, [list, count])

	return Math.min(inView, count - 1)
}
