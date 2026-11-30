import type { PathnameStore } from '../../../primitives/current/context.ts'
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

/**
 * The stops of the dot of the rail for `letters`, the letters of one section:
 * for each letter with a mark on `track`, the line of `body` at which the dot
 * is at the center of the mark. The line of a letter is the line at which its
 * first page becomes the page at the line ({@link markAt}): half of an item
 * above that page. A letter that shows no box has no stop.
 */
export function getStops(
	body: HTMLElement,
	track: HTMLElement,
	letters: readonly RailEntry[],
): Stop[] {
	const origin = body.getBoundingClientRect().top - body.scrollTop

	const trackTop = track.getBoundingClientRect().top

	return letters.flatMap((entry) => {
		const key = toKey(entry)

		const item = body
			.querySelector(`[data-rail-mark="${key}"]`)
			?.closest('[data-slot="sidebar-item"]')
			?.getBoundingClientRect()

		const band = track.querySelector(`[data-mark="${key}"]`)?.getBoundingClientRect()

		return item && band && item.height > 0 && band.height > 0
			? [
					{
						line: item.top - origin - item.height / 2,
						center: (band.top + band.bottom) / 2 - trackTop,
					},
				]
			: []
	})
}

/**
 * The key of the letter of the current page in `sections`, from the path of
 * `UIProvider`. Without a current page, there is no key.
 */
export function currentMark(
	sections: readonly RailSection[],
	paths: PathnameStore | undefined,
): string | undefined {
	for (const { section, links } of sections) {
		const page = paths && links.find((candidate) => paths.exact.get(candidate.path))

		if (page) return toKey({ section, letter: getInitial(page) })
	}

	return undefined
}
