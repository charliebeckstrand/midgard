// @vitest-environment node

import { describe, expect, it } from 'vitest'
import { pageSlots } from '../../components/pagination/pagination-slots'

// The slots that show at one width: the slots that both widths share, and the slots of that width.
const shown = (page: number, count: number, width: 'wide' | 'narrow') =>
	pageSlots(page, count)
		.filter((slot) => slot.width === undefined || slot.width === width)
		.map((slot) => (typeof slot.key === 'number' ? slot.key : '…'))

describe('pageSlots', () => {
	it('returns no slots when there are no pages', () => {
		expect(pageSlots(1, 0)).toEqual([])
	})

	it('shows every page at each width when the count fits five slots', () => {
		expect(pageSlots(3, 5)).toEqual([1, 2, 3, 4, 5].map((key) => ({ key, width: undefined })))
	})

	it('shows every page of a count that fits seven slots only at the wide width', () => {
		expect(shown(1, 7, 'wide')).toEqual([1, 2, 3, 4, 5, 6, 7])

		expect(shown(1, 7, 'narrow')).toEqual([1, 2, 3, '…', 7])
	})

	it('keeps the first and the last page and a fixed count of slots at each page', () => {
		for (let page = 1; page <= 12; page++) {
			const wide = shown(page, 12, 'wide')

			const narrow = shown(page, 12, 'narrow')

			expect(wide).toHaveLength(7)

			expect(narrow).toHaveLength(5)

			for (const slots of [wide, narrow]) {
				expect(slots[0]).toBe(1)

				expect(slots.at(-1)).toBe(12)

				expect(slots).toContain(page)
			}
		}
	})

	it('shows a longer run at the end near the current page', () => {
		expect(shown(4, 12, 'wide')).toEqual([1, 2, 3, 4, 5, '…', 12])

		expect(shown(4, 12, 'narrow')).toEqual([1, '…', 4, '…', 12])

		expect(shown(10, 12, 'wide')).toEqual([1, '…', 8, 9, 10, 11, 12])

		expect(shown(10, 12, 'narrow')).toEqual([1, '…', 10, 11, 12])
	})

	it('keeps the current page and its siblings in the middle', () => {
		expect(shown(6, 12, 'wide')).toEqual([1, '…', 5, 6, 7, '…', 12])

		expect(shown(6, 12, 'narrow')).toEqual([1, '…', 6, '…', 12])
	})

	it('never marks the current page for one width only', () => {
		for (let page = 1; page <= 12; page++) {
			expect(pageSlots(page, 12).find((slot) => slot.key === page)?.width).toBeUndefined()
		}
	})

	it('takes a page out of the range to the nearest end', () => {
		expect(pageSlots(0, 12)).toEqual(pageSlots(1, 12))

		expect(pageSlots(20, 12)).toEqual(pageSlots(12, 12))
	})
})
