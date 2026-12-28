'use client'

import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import { seededQuery } from 'shared/queries'
import { fetchSharing, saveSharing } from '../api/sharing-api'
import type { Sharing } from '../types'
import { useHeld } from './use-held'

/** The key of how others reach the collection of the user. */
export const SHARING_KEY = ['sharing'] as const

/** How others reach the collection of the user. `initial` is what the page read on the server (see `seededQuery`). A shared page has none, and reads nothing. */
export function useSharing(initial: Seed<Sharing> | undefined) {
	return useQuery({
		queryKey: SHARING_KEY,
		queryFn: initial ? ({ signal }) => fetchSharing(signal) : skipToken,
		...(initial && seededQuery(initial)),
	})
}

/** What {@link useSharing} holds now, for a component outside the collection, such as the settings (see {@link useHeld}). */
export function useHeldSharing(): Sharing | undefined {
	return useHeld<Sharing>(SHARING_KEY)
}

/** Makes the collection public or private. One change runs at a time, so the last pick is the one that stays. */
export function useSaveSharing() {
	const client = useQueryClient()

	return useMutation({
		scope: { id: 'save-sharing' },
		mutationFn: (isPublic: boolean) => saveSharing(isPublic),
		onSuccess: (stored) => client.setQueryData<Sharing>(SHARING_KEY, stored),
	})
}
