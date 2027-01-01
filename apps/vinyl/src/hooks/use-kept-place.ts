'use client'

import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'
import type { GridHandle } from 'ui/modules/grid'
import type { VinylRecord } from '../types'
import type { CollectionView } from '../utilities/collection-settings'

/** The bottom of the header and of the sticky headers of the list. */
function visibleEdge(page: HTMLElement): number {
	const bar = page.ownerDocument.querySelector('[data-view="bar"]')

	const list = page.querySelector('[data-view="list"]')

	// A header sticks, and its row does not. A phone hides the headers, and their bottom is then 0.
	return Math.max(
		bar?.getBoundingClientRect().bottom ?? 0,
		list?.getBoundingClientRect().top ?? 0,
		list?.querySelector('th')?.getBoundingClientRect().bottom ?? 0,
	)
}

/**
 * The number of the first record in view, or `undefined` for none. The header covers the records
 * that scroll under it, and in the list, the headers do too. A record counts only when more
 * than half of it clears that bar and the headers.
 */
function findFirstInView(page: HTMLElement): number | undefined {
	const edge = visibleEdge(page)

	const rows = page.querySelectorAll<HTMLElement>('[data-row-index]')

	const start = rows[0]

	if (!start) return

	// At the start of a collection one measurement is enough.
	const box = start.getBoundingClientRect()

	if ((box.top + box.bottom) / 2 > edge) return Number(start.dataset.rowIndex)

	// The tops are in row order, but two cards in one wall row can have
	// different heights. Find the first row that starts below the edge.
	let low = 1
	let high = rows.length

	while (low < high) {
		const middle = Math.floor((low + high) / 2)

		if (rows.item(middle).getBoundingClientRect().top <= edge) low = middle + 1
		else high = middle
	}

	let first = rows[low]
	let rowTop: number | undefined

	// Only the preceding row can straddle the edge. Check every card in
	// it, keeping the earliest one with more than half its height visible.
	for (let index = low - 1; index > 0; index--) {
		const row = rows.item(index)

		const { top, bottom } = row.getBoundingClientRect()

		if (rowTop !== undefined && top < rowTop) break

		rowTop = top

		if ((top + bottom) / 2 > edge) first = row
	}

	return first && Number(first.dataset.rowIndex)
}

/**
 * Keeps the first record in view when the page changes between the wall and the list. At the
 * start of the collection, the other view starts there too.
 *
 * @param page - The box that holds the records.
 * @param grid - The commands of the Grid of the list. A long Grid renders only the rows in
 * view, so it scrolls to a record itself.
 * @param records - The records, in the order that both views show.
 * @param view - The view that the user chose.
 * @param inList - The view that shows. It is a deferred copy of the choice, so the page still has
 * the last view in the commit that changes `view`, and the hook reads the place there.
 */
export function useKeptPlace(
	page: RefObject<HTMLElement | null>,
	grid: RefObject<GridHandle | null>,
	records: readonly VinylRecord[],
	view: CollectionView,
	inList: boolean,
): void {
	const place = useRef<{ index?: number; inList: boolean }>(undefined)

	const pending = (view === 'list') !== inList

	useLayoutEffect(() => {
		if (pending && page.current) place.current = { index: findFirstInView(page.current), inList }
	}, [pending, inList, page])

	useLayoutEffect(() => {
		if (!place.current || place.current.inList === inList) return

		const { index } = place.current

		place.current = undefined

		// The first wall card can still be in view at an offset that hides a whole phone row.
		if (index === 0 && inList && !grid.current && window.scrollY > 0) {
			window.scrollTo({ top: 0, behavior: 'instant' })
		}

		const record = index ? records[index] : undefined

		if (!record) return

		if (inList && grid.current) grid.current.scrollToRow(record.id)
		else {
			page.current
				?.querySelector(`[data-row-index="${index}"]`)
				?.scrollIntoView({ block: 'start', behavior: 'instant' })
		}
	}, [inList, page, grid, records])
}
