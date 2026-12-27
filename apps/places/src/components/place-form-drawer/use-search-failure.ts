'use client'

import { useMemo, useState } from 'react'
import type { AddressProvider } from 'ui/address-input'

/** The props for the search, and whether its last answer was a failure. */
type SearchFailure = {
	/** The provider and the error handler for the `AddressInput`. */
	searchProps: { provider: AddressProvider; onError: () => void }
	failed: boolean
	/** Drops the failure, for a value that needs no search, such as coordinates. */
	clear: () => void
}

/**
 * Holds whether the last search of an `AddressInput` failed, which the field does
 * not say itself. The failure stays until a search answers or `clear` runs,
 * because the service is not known to work before that.
 *
 * @param provider - The provider of the search. Hold its identity.
 */
export function useSearchFailure(provider: AddressProvider): SearchFailure {
	const [failed, setFailed] = useState(false)

	const search = useMemo<AddressProvider>(
		() => async (query, options) => {
			const matches = await provider(query, options)

			setFailed(false)

			return matches
		},
		[provider],
	)

	return {
		searchProps: { provider: search, onError: () => setFailed(true) },
		failed,
		clear: () => setFailed(false),
	}
}
