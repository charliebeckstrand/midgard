'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { fetchReleaseAhead } from '../api/catalog-api'
import { fetchSharedTracks, fetchSharedTracksAhead } from '../api/shared-api'
import { useSharedId } from '../hooks/use-shared-id'
import type { Track, VinylRecord } from '../types'
import { CATALOG_OPTIONS, catalogKeys, useRelease } from './catalog-queries'

/** The tracks of a record, and the state of their read while there are none. */
export type TracksRead = {
	tracks: readonly Track[] | undefined
	isError: boolean
	failureCount: number
	/** Reads the tracks again after a failure. */
	retry: () => void
}

/** The query key of the tracks of a record of a shared collection. */
const sharedTracksKey = (sharedId: string | undefined, id: string) =>
	['shared', sharedId, 'tracks', id] as const

/** The tracks of a record of the page. A visitor reads them through the shared collection, because the catalog answers only its owner. */
export function useRecordTracks({ id, releaseId }: VinylRecord): TracksRead {
	const sharedId = useSharedId()

	const release = useRelease(sharedId === undefined ? releaseId : undefined)

	const shared = useQuery({
		...CATALOG_OPTIONS,
		queryKey: sharedTracksKey(sharedId, id),
		queryFn: ({ signal }) => fetchSharedTracks(sharedId ?? '', id, signal),
		enabled: sharedId !== undefined,
	})

	const { isError, failureCount, refetch } = sharedId === undefined ? release : shared

	return {
		tracks: shared.data ?? release.data?.tracks,
		isError,
		failureCount,
		retry: () => void refetch(),
	}
}

/**
 * Gives a function that reads the tracks of a record before the reader opens it. It
 * resolves to `false` when Discogs has no room for the read.
 *
 * @remarks The read is not a query, because the viewer would share its failures and its
 * waits. Only a good answer goes into the cache of the viewer.
 */
export function useReadTracksAhead() {
	const client = useQueryClient()

	const sharedId = useSharedId()

	return useCallback(
		async (
			{ id, releaseId }: Pick<VinylRecord, 'id' | 'releaseId'>,
			signal?: AbortSignal,
		): Promise<boolean> => {
			const isShared = sharedId !== undefined

			const key = isShared ? sharedTracksKey(sharedId, id) : catalogKeys.release(releaseId)

			if (client.getQueryData(key) !== undefined) return true

			const answer = await (isShared
				? fetchSharedTracksAhead(sharedId, id, signal)
				: fetchReleaseAhead(releaseId, signal))

			if (answer === undefined) return false

			// No viewer holds the answer yet, so it stays for as long as it is fresh.
			client.setQueryDefaults(key, { gcTime: CATALOG_OPTIONS.staleTime })

			client.setQueryData(key, answer)

			return true
		},
		[client, sharedId],
	)
}
