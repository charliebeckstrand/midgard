import type { BarrelApi } from '../../plugin/api.ts'
import { findPages } from '../../plugin/pages.ts'
import { keywordsByPath } from '../keywords.ts'
import type { SearchEntry } from '../types.ts'
import type { SearchSource } from './source.ts'
import { apiSource } from './sources/api.ts'
import { pageSource } from './sources/pages.ts'

// The build of the search. The docs plugin runs it in Node and serves its
// result as `virtual:docs/search`.

/** The sources of the entries, in the order of their entries for each page. */
const SOURCES: readonly SearchSource[] = [pageSource, apiSource]

/**
 * The entries of the search of the docs at `docs`: each page, each of its
 * tabs, and each component of its API reference. The entry of a component
 * holds the names of its props and events. Each source runs on each page, and
 * the entries keep the order of the pages and of {@link SOURCES}. `readApi`
 * gives the API data of a barrel.
 */
export async function collectEntries(
	docs: string,
	readApi: (barrel: string) => Promise<BarrelApi>,
): Promise<SearchEntry[]> {
	const pages = await findPages(docs)

	const tools = { readApi, keywords: keywordsByPath(new Set(pages.map((page) => page.path))) }

	const found = await Promise.all(
		pages.flatMap((page) => SOURCES.map((source) => source(page, tools))),
	)

	return found.flat()
}
