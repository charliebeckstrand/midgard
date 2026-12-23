import type { BarrelApi } from '../../plugin/api.ts'
import type { Page } from '../../plugin/pages.ts'
import type { SearchEntry } from '../types.ts'

/** What a source can read, in addition to the page. */
export type SourceTools = {
	/** Gives the API data of a barrel, such as `components/button`. */
	readApi: (barrel: string) => Promise<BarrelApi>
	/** The words of `keywords.ts` for each page, by the path of the page. */
	keywords: ReadonlyMap<string, readonly string[]>
}

/**
 * A source of entries: a function that gives the entries of one page and its
 * tabs. To add a kind of entry, write a source in `sources/` and add it to
 * `SOURCES` in `index.ts`.
 */
export type SearchSource = (page: Page, tools: SourceTools) => Promise<SearchEntry[]>
