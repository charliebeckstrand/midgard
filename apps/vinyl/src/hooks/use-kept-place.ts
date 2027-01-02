'use client'

import type { RefObject } from 'react'
import { useLayoutEffect, useRef } from 'react'
import type { CollectionView } from '../utilities/collection-settings'

/**
 * The number of the first record in view, or `undefined` for none. The header covers the records
 * that scroll under it. A record counts only when more than half of it clears that bar.
 */
function findFirstInView(page: HTMLElement): number | undefined {
	const bar = page.ownerDocument.querySelector('[data-view="bar"]')

	const edge = bar?.getBoundingClientRect().bottom ?? 0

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
 * @param view - The view that the user chose.
 * @param inList - The view that shows. It is a deferred copy of the choice, so the page still has
 * the last view in the commit that changes `view`, and the hook reads the place there.
 */
export function useKeptPlace(
	page: RefObject<HTMLElement | null>,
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

		// The first wall card can still be in view at an offset that hides a whole row of the list.
		if (index === 0 && inList && window.scrollY > 0) {
			window.scrollTo({ top: 0, behavior: 'instant' })
		}

		if (!index) return

		page.current
			?.querySelector(`[data-row-index="${index}"]`)
			?.scrollIntoView({ block: 'start', behavior: 'instant' })
	}, [inList, page])
}
