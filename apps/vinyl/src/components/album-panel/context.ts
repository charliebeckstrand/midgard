import { createContext, use } from 'react'

/**
 * The way back to the results, for an album that shows in the search. An album
 * in a drawer of its own has none.
 */
export const SearchReturnContext = createContext<(() => void) | undefined>(undefined)

/** Goes back to the results of the search, or `undefined` outside the search. */
export function useSearchReturn() {
	return use(SearchReturnContext)
}
