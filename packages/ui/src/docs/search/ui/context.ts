import { createContext } from 'ui/core'

/** The state of the search, which the button and the palette share. */
export type SearchContextValue = {
	open: boolean
	/** Opens or closes the palette. A close clears the query. */
	setOpen: (open: boolean) => void
	/** The text in the search field of the palette. */
	query: string
	setQuery: (query: string) => void
	/**
	 * Opens the palette, after its module loads, with `query` in its search
	 * field. `onPick` runs when the reader picks a result of this open, in the
	 * press of the pick. A click that opens the result in a new tab is no pick.
	 */
	request: (options?: { query?: string; onPick?: () => void }) => void
	/** Runs the `onPick` of the request that opened the palette. The results call it. */
	pick: () => void
	preload: () => void
}

// The provider is `DocsSearch` in `search-provider.tsx`.
export const [SearchContext, useSearch] = createContext<SearchContextValue>('DocsSearch')
