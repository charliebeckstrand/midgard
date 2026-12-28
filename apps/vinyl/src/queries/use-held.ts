'use client'

import type { QueryKey } from '@tanstack/react-query'
import { notifyManager, useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

/**
 * The data that the cache has for `queryKey` now, for a component outside the
 * collection, such as the search. It is `undefined` until the page has the data.
 * The server render and the hydration have `stored`, the data that the page read
 * on the server.
 *
 * The hook only reads the entry and never asks for it. A second query on that
 * entry would take the place of its options, and with them the seed, so a visit
 * after Back would start with an old list.
 */
export function useHeld<Data>(queryKey: QueryKey, stored?: Data): Data | undefined {
	const client = useQueryClient()

	return useSyncExternalStore(
		// The cache can report a change during a render, so the batch waits for the end of it.
		(onChange) => client.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
		() => client.getQueryData<Data>(queryKey),
		() => stored,
	)
}
