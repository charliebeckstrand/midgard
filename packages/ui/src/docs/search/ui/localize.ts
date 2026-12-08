import pages from 'virtual:docs/pages'
import type { IntlShape } from 'ui/primitives/intl'
import { sectionLabel } from '../../app/app-messages.ts'
import { pageName, tabName } from '../../kit/names.ts'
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

/** The slug of the tab of a path, the last part before the hash: `/grid/sorting#basic` gives `sorting`. */
function slugOfHref(href: string): string {
	return href.split('#')[0]?.split('/').at(-1) ?? ''
}

/**
 * The entry with its label in the language of the reader. A page keeps its
 * name, and takes its common name as `alias` when the two are not the same
 * words. "Copy button" is the same as `CopyButton`, so it is no alias.
 */
function localizeLabel<T extends Matchable>(intl: IntlShape, option: T): T {
	if (option.kind === 'page') {
		const alias = pageName(intl, option.href, option.label)

		return normalize(alias).replaceAll(' ', '') === normalize(option.label)
			? option
			: { ...option, alias }
	}

	if (option.kind === 'tab') {
		return { ...option, label: tabName(intl, slugOfHref(option.href), option.label) }
	}

	return option
}

/**
 * Where the entry is, in the language of the reader: the section of a page,
 * the page and the name of a tab, as in "Grid › Sorting", and the page of a
 * component. The names from the code stay
 * as they are.
 */
function formatPlace(intl: IntlShape, option: Matchable): string {
	if (option.kind === 'page') return sectionLabel(intl, findSection(option.href))

	if (option.kind === 'tab') return `${option.context} › ${option.label}`

	const [page, tab] = option.context.split(' › ')

	return tab === undefined
		? option.context
		: `${page} › ${tabName(intl, slugOfHref(option.href), tab)}`
}

/**
 * The entry as the reader sees it: its label and its place in the language of
 * the reader, and the common name of a page as its `alias`. The query matches
 * the place as well as the English context, so an English word, such as
 * "sorting", finds the same entries in each language.
 */
export function localizeEntry<T extends Matchable>(intl: IntlShape, entry: T): T {
	const named = localizeLabel(intl, entry)

	return { ...named, place: formatPlace(intl, named) }
}
