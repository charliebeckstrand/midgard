import type { PathnameStore } from '../../../primitives/current/context.ts'
import { getInitial, type RailEntry, type RailSection, toKey } from './model.ts'

// The link between the index rail and the body of the sidebar: the element
// that a jump brings to the top, and the mark of the item at the top.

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
 * The key of the page at the top of `body`: the first page item that shows,
 * and whose box is at least half in view. A page of a closed section shows no
 * box, so the rail goes past a closed section to the next letter. A closed
 * section has no dot, so a mark for it would hide the dot, and the next letter
 * would show it again with no move.
 */
export function markAtTop(body: HTMLElement): string | undefined {
	const top = body.getBoundingClientRect().top

	const item = Array.from(body.querySelectorAll<HTMLElement>('[data-rail-mark]')).find(
		(candidate) => {
			const box = candidate.getBoundingClientRect()

			return box.height > 0 && box.bottom - top > box.height / 2
		},
	)

	return item?.dataset.railMark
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
