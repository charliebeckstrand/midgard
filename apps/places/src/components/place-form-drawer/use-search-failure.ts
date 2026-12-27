'use client'

import { useMemo, useState } from 'react'
import type { AddressProvider } from 'ui/address-input'

/** The props for the search, and whether its last answer was a failure. */
type SearchFailure = {
	/** The provider and the error handler for the `AddressInput`. */
	searchProps: { provider: AddressProvider; onError: () => void }
	failed: boolean
}

/**
 * Tells a search that failed from one that found nothing, because the list of an
 * `AddressInput` is empty for both. The failure stays until a search answers.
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

	return { searchProps: { provider: search, onError: () => setFailed(true) }, failed }
}
