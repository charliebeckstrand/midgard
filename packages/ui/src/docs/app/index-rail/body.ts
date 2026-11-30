import type { PathnameStore } from '../../../primitives/current/context.ts'
import type { PageLink } from '../../plugin/pages.ts'
import { getInitial, type RailEntry, type RailSection, type Stop, toKey } from './model.ts'

// The link between the index rail and the body of the sidebar: the element
// that a jump brings to the top, the mark of the item at the line of the body,
// and the stops of the dot.

/**
 * The element that a jump to `entry` brings to the top of `body`: the section
 * of a section entry, or the item of the first page with the letter in the
 * section. When that item is the first in its section, the section comes to
 * the top instead, so that the title of the section comes with the first
 * page. A page name is a word of the code (`plugin/pages.ts`), and a section
 * is a folder, so the key needs no escape in the selector.
 */
function getAnchor(body: HTMLElement, entry: RailEntry): Element | undefined | null {
	const section = body.querySelector(`[data-docs-section="${entry.section}"]`)

	if (entry.letter === undefined) return section

	const item = body
		.querySelector(`[data-rail-mark="${toKey(entry)}"]`)
		?.closest('[data-slot="sidebar-item"]')

	return section?.querySelector('[data-slot="sidebar-item"]') === item ? section : item
}

/** Scrolls `body` so that the anchor of `entry` is at its top. */
export function scrollToEntry(body: HTMLElement, entry: RailEntry) {
	const anchor = getAnchor(body, entry)

	if (!anchor) return

	body.scrollTop += anchor.getBoundingClientRect().top - body.getBoundingClientRect().top
}

/**
 * The key of the page at `line` of `body`, in px from the top of its content
 * (`readingLine`): the first page item that shows, and whose box is at least
 * half below the line, or else the last page. A page of a closed section shows
 * no box, so the rail goes past a closed section to the next letter. A closed
 * section has no dot, so a mark for it would hide the dot, and the next letter
 * would show it again with no move.
 */
export function markAt(body: HTMLElement, line: number): string | undefined {
	const top = body.getBoundingClientRect().top - body.scrollTop + line

	const shown = Array.from(body.querySelectorAll<HTMLElement>('[data-rail-mark]'))
		.map((item) => ({ item, box: item.getBoundingClientRect() }))
		.filter(({ box }) => box.height > 0)

	// At the end of the scroll, the line is at the end of the content, past each page.
	const at = shown.find(({ box }) => box.bottom - top > box.height / 2) ?? shown.at(-1)

	return at?.item.dataset.railMark
}

/** The box of each page item of the letter `key` in `body` that shows, in the order of the body. */
function itemBoxes(body: HTMLElement, key: string): DOMRect[] {
	return Array.from(body.querySelectorAll(`[data-rail-mark="${key}"]`), (mark) =>
		mark.closest('[data-slot="sidebar-item"]')?.getBoundingClientRect(),
	).filter((box): box is DOMRect => box !== undefined && box.height > 0)
}

/**
 * The line of `body` at which the first page of `entry` is at the top of the
 * view, in px from the top of its content. A section entry has no line.
 */
export function pageLine(body: HTMLElement, entry: RailEntry): number | undefined {
	const first = entry.letter === undefined ? undefined : itemBoxes(body, toKey(entry))[0]

	return first && first.top - body.getBoundingClientRect().top + body.scrollTop
}

/**
 * The stops of the dot of the rail for `letters`, the letters of one section.
 * The pages of a letter share the band of its mark on `track`, so the dot
 * moves through the band as the line of `body` moves through the pages: it is
 * at the top of the band when the first page becomes the page at the line
 * ({@link markAt}), half of an item above that page. The last stop puts the
 * dot at the bottom of the last band when the last page of the section stops
 * being the page at the line. A letter that shows no box has no stop.
 */
export function getStops(
	body: HTMLElement,
	track: HTMLElement,
	letters: readonly RailEntry[],
): Stop[] {
	const origin = body.getBoundingClientRect().top - body.scrollTop

	const trackTop = track.getBoundingClientRect().top

	const marks = letters.flatMap((entry) => {
		const key = toKey(entry)

		const items = itemBoxes(body, key)

		const band = track.querySelector(`[data-mark="${key}"]`)?.getBoundingClientRect()

		const first = items[0]

		const last = items.at(-1)

		return first && last && band && band.height > 0 ? [{ first, last, band }] : []
	})

	const end = marks.at(-1)

	if (!end) return []

	return [
		...marks.map(({ first, band }) => ({
			line: first.top - origin - first.height / 2,
			y: band.top - trackTop,
		})),
		{ line: end.last.bottom - origin - end.last.height / 2, y: end.band.bottom - trackTop },
	]
}

/**
 * The home of the dot in the mark of the letter `key`, as a part of the height
 * of the mark from its top: the center of the share of the page `path`, or of
 * the first page of the letter when `path` is not one of its pages. Each page
 * of a letter has an equal share of its mark ({@link getStops}), so the home
 * is the place of the dot while that page is at the top of the body.
 */
export function homeSlot(
	sections: readonly RailSection[],
	key: string | undefined,
	path: string | undefined,
): number {
	const [section, letter] = key?.split('/') ?? []

	const pages =
		sections
			.find((candidate) => candidate.section === section)
			?.links.filter((page) => getInitial(page) === letter) ?? []

	const index = Math.max(
		pages.findIndex((page) => page.path === path),
		0,
	)

	return pages.length > 0 ? (index + 0.5) / pages.length : 0.5
}

/** The current page in `sections`, from the path of `UIProvider`. */
export function currentPage(
	sections: readonly RailSection[],
	paths: PathnameStore | undefined,
): PageLink | undefined {
	return paths && sections.flatMap(({ links }) => links).find((page) => paths.exact.get(page.path))
}
