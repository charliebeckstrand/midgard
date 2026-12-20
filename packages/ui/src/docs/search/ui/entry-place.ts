import pages from 'virtual:docs/pages'
import type { IntlShape } from 'ui/primitives/intl'
import { sectionLabel } from '../../app/app-messages.ts'
import { humanize } from '../../kit/humanize.ts'
import type { Matchable } from '../engine/index.ts'
import { normalize } from '../engine/index.ts'

/**
 * The section of the page of an entry, such as `modules` for
 * `/modules/grid/sorting` or `components` for `/button#api-Button`. Each
 * result shows the name of its section, and a page shows the icon of its
 * section.
 */
export function findSection(href: string): string {
	const path = href.split('#')[0] ?? href

	const page = pages.find((link) => path === link.path || path.startsWith(`${link.path}/`))

	return page?.category ?? ''
}

/**
 * The entry with the common name of a page as its `alias`, when the name and
 * the common name are not the same words. "Copy button" is the same as
 * `CopyButton`, so it is no alias.
 */
function nameAlias<T extends Matchable>(option: T): T {
	if (option.kind !== 'page') return option

	const alias = humanize(option.label)

	return normalize(alias).replaceAll(' ', '') === normalize(option.label)
		? option
		: { ...option, alias }
}

/**
 * Where the entry is: the section of a page, the page and the name of a tab,
 * as in "Grid › Sorting", and the page of a component.
 */
function formatPlace(intl: IntlShape, option: Matchable): string {
	if (option.kind === 'page') return sectionLabel(intl, findSection(option.href))

	if (option.kind === 'tab') return `${option.context} › ${option.label}`

	return option.context
}

/**
 * The entry as the reader sees it: its place, and the common name of a page
 * as its `alias`. The query matches the place as well as the label.
 */
export function placeEntry<T extends Matchable>(intl: IntlShape, entry: T): T {
	const named = nameAlias(entry)

	return { ...named, place: formatPlace(intl, named) }
}
