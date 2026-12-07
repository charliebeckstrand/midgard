import { clamp } from '../../utilities/clamp'

/**
 * The count of slots of the page window at the `sm` width of the pagination
 * container and above.
 */
const WIDE_SLOTS = 7

/** The count of slots of the page window below the `sm` width of the pagination container. */
const NARROW_SLOTS = 5

/**
 * The width at which only one window shows a slot. A slot with no width shows
 * in both windows.
 */
type SlotWidth = 'wide' | 'narrow'

/**
 * One slot of the page list: a page number, or the gap after the first page
 * or before the last page. A slot that only one window holds names that window.
 *
 * @internal
 */
export type PageSlot = {
	key: number | 'start-gap' | 'end-gap'
	width: SlotWidth | undefined
}

type PageWindow = { pages: number[]; start: boolean; end: boolean }

function range(from: number, to: number): number[] {
	return Array.from({ length: to - from + 1 }, (_, index) => from + index)
}

// A window of a fixed count of slots. It keeps the first and the last page, and
// the current page with its siblings. A gap takes the place of each skipped run.
// Near an end, the window shows a longer run at that end, so the count of slots
// does not change.
function pageWindow(page: number, count: number, slots: number): PageWindow {
	if (count <= slots) return { pages: range(1, count), start: false, end: false }

	const siblings = (slots - 5) / 2

	const run = 2 * siblings + 3

	if (page <= siblings + 3) return { pages: [...range(1, run), count], start: false, end: true }

	if (page >= count - siblings - 2)
		return { pages: [1, ...range(count - run + 1, count)], start: true, end: false }

	return { pages: [1, ...range(page - siblings, page + siblings), count], start: true, end: true }
}

function toWidth(wide: boolean, narrow: boolean): SlotWidth | undefined {
	if (wide && narrow) return undefined

	return wide ? 'wide' : 'narrow'
}

/**
 * The slots of the page list, in page order: the union of the wide window of
 * seven slots and the narrow window of five slots. Each window keeps the first
 * and the last page, so the row keeps one length while the current page
 * changes. The current page is in both windows.
 *
 * @param page - The current page, from 1. A page out of the range goes to the nearest end.
 * @param count - The count of pages.
 * @returns The slots, or no slots when `count` is less than 1.
 * @internal
 */
export function pageSlots(page: number, count: number): PageSlot[] {
	if (count < 1) return []

	const current = clamp(page, 1, count)

	const wide = pageWindow(current, count, WIDE_SLOTS)

	const narrow = pageWindow(current, count, NARROW_SLOTS)

	const pages = [...new Set([...wide.pages, ...narrow.pages])].sort((a, b) => a - b)

	const slots: PageSlot[] = []

	for (const item of pages) {
		if (item === count && (wide.end || narrow.end))
			slots.push({ key: 'end-gap', width: toWidth(wide.end, narrow.end) })

		slots.push({
			key: item,
			width: toWidth(wide.pages.includes(item), narrow.pages.includes(item)),
		})

		if (item === 1 && (wide.start || narrow.start))
			slots.push({ key: 'start-gap', width: toWidth(wide.start, narrow.start) })
	}

	return slots
}
