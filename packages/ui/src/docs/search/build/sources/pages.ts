import { humanize } from '../../../kit/humanize.ts'
import type { SearchEntry } from '../../types.ts'
import type { SearchSource } from '../source.ts'

/**
 * The entry of the page, with its keywords, and the entry of each of its tabs.
 * The first tab is at the path of the page, so it has no entry of its own. Its
 * name is a keyword of the page, so `bar` finds the Chart page, which shows
 * the Bar tab first.
 */
export const pageSource: SearchSource = async (page, { keywords }) => {
	const { home } = page

	const words = [
		...(keywords.get(page.path) ?? []),
		...(home && home !== page.name ? [home.toLowerCase()] : []),
	]

	return [
		{
			kind: 'page',
			label: page.name,
			href: page.path,
			context: humanize(page.category),
			...(words.length > 0 && { keywords: words }),
		},
		...page.tabs.map(
			(name): SearchEntry => ({
				kind: 'tab',
				label: humanize(name),
				href: `${page.path}/${name}`,
				context: page.name,
			}),
		),
	]
}
