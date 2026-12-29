'use client'

import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'
import type { GridHandle } from 'ui/modules/grid'
import type { VinylRecord } from '../types'

/**
 * The number of the first record in view, or `undefined` for none. The bar covers the records
 * that scroll under it, and in the Grid, the headers do too. A record that is more than half
 * covered is not in view.
 */
function findFirstInView(page: HTMLElement): number | undefined {
	const bar = page.querySelector('[data-view="bar"]')

	const grid = page.querySelector('[data-view="grid"]')

	// A header sticks, and its row does not. A phone hides the headers, and their bottom is then 0.
	const edge = Math.max(
		bar?.getBoundingClientRect().bottom ?? 0,
		grid?.getBoundingClientRect().top ?? 0,
		grid?.querySelector('th')?.getBoundingClientRect().bottom ?? 0,
	)

	const rows = page.querySelectorAll<HTMLElement>('[data-row-index]')

	const first = Array.from(rows).find((row) => {
		const { top, bottom } = row.getBoundingClientRect()

		return (top + bottom) / 2 > edge
	})

	return first && Number(first.dataset.rowIndex)
}

/**
 * Keeps the first record in view when the page changes between the covers and the Grid. At the
 * start of the collection, the other view starts there too.
 *
 * @param page - The box that holds the bar and the records.
 * @param grid - The commands of the Grid. A long Grid renders only the rows in view, so it
 * scrolls to a record itself.
 * @param records - The records, in the order that both views show.
 * @param inGrid - The view that shows. It can change some time after the press.
 * @returns What to call before the change.
 */
export function useKeptPlace(
	page: RefObject<HTMLElement | null>,
	grid: RefObject<GridHandle | null>,
	records: readonly VinylRecord[],
	inGrid: boolean,
): () => void {
	const place = useRef<{ index?: number; inGrid: boolean }>(undefined)

	useLayoutEffect(() => {
		if (!place.current || place.current.inGrid === inGrid) return

		const { index } = place.current

		place.current = undefined

		const record = index ? records[index] : undefined

		if (!record) return

		if (inGrid) grid.current?.scrollToRow(record.id)
		else {
			page.current
				?.querySelector(`[data-row-index="${index}"]`)
				?.scrollIntoView({ block: 'start', behavior: 'instant' })
		}
	}, [inGrid, page, grid, records])

	return () => {
		place.current = { index: page.current ? findFirstInView(page.current) : undefined, inGrid }
	}
}
