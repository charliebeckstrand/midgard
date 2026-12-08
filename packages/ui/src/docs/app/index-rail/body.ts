import type { RailEntry } from './model.ts'
import { toKey } from './model.ts'

// The link between the index rail and the body of the sidebar: the element
// that a jump brings to the top.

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
