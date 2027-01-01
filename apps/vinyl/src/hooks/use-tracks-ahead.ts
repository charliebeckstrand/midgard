'use client'

import type { RefObject } from 'react'
import { useEffect, useEffectEvent, useRef } from 'react'
import { useReadTracksAhead } from '../queries/tracks-queries'
import type { VinylRecord } from '../types'
import { findInView } from './use-covers-in-view'

/** How many reads run at a time. */
const READS = 2

/** How long the page must be still before the hook reads what is in view, in milliseconds. */
const SETTLE_MS = 300

/** How long the hook waits when Discogs has no room, in milliseconds. */
const REST_MS = 15_000

/**
 * Reads the tracks of the records in view before the reader opens one, so the viewer
 * opens with its tracks. The record under the mouse or with the focus goes first. An
 * open never waits for these reads.
 *
 * @param page - The box that holds the records.
 * @param records - The records, in the order of the page.
 */
export function useTracksAhead(
	page: RefObject<HTMLElement | null>,
	records: readonly VinylRecord[],
): void {
	const readAhead = useReadTracksAhead()

	const recordAt = useEffectEvent((index: number) => records[index])

	const settleAgain = useRef<(() => void) | undefined>(undefined)

	useEffect(() => {
		const root = page.current

		if (!root) return

		const leave = new AbortController()

		const { signal } = leave

		let queue: VinylRecord[] = []
		let running = 0
		let settle: ReturnType<typeof setTimeout> | undefined
		let rest: ReturnType<typeof setTimeout> | undefined

		const readNext = async () => {
			const record = running < READS && !rest && !signal.aborted && queue.shift()

			if (!record) return

			running += 1

			// After a failure, the viewer reads the tracks itself, and tells about it.
			const taken = await readAhead(record, signal).catch(() => true)

			running -= 1

			if (!taken && !signal.aborted) {
				queue.unshift(record)

				rest ??= setTimeout(() => {
					rest = undefined

					start()
				}, REST_MS)
			}

			void readNext()
		}

		const start = () => {
			for (let count = running; count < READS; count += 1) void readNext()
		}

		const readInView = () => {
			const range = findInView(root.querySelectorAll('[data-row-index]'))

			if (!range) return

			const [first = 0, last = first] = range.split('-').map(Number)

			queue = Array.from({ length: last - first + 1 }, (_, offset) =>
				recordAt(first + offset),
			).filter((record) => record !== undefined)

			start()
		}

		const settleInView = () => {
			clearTimeout(settle)

			settle = setTimeout(readInView, SETTLE_MS)
		}

		const readFirst = ({ target }: Event) => {
			const row = target instanceof Element && target.closest('[data-row-index]')

			const record = row && recordAt(Number(row.getAttribute('data-row-index')))

			if (!record) return

			queue = [record, ...queue.filter((other) => other !== record)]

			start()
		}

		settleAgain.current = settleInView

		root.addEventListener('pointerover', readFirst, { signal })
		root.addEventListener('focusin', readFirst, { signal })

		// The list scrolls in a box of its own, and a scroll does not bubble.
		document.addEventListener('scroll', settleInView, { capture: true, passive: true, signal })

		return () => {
			leave.abort()

			settleAgain.current = undefined

			clearTimeout(settle)
			clearTimeout(rest)
		}
	}, [page, readAhead])

	// Each render can put other records in view. A record that the cache holds costs no request.
	useEffect(() => settleAgain.current?.())
}
