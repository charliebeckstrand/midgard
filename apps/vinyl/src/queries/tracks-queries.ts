'use client'

import { useQuery } from '@tanstack/react-query'
import { fetchSharedTracks } from '../api/shared-api'
import { useSharedId } from '../hooks/use-shared-id'
import type { Track, VinylRecord } from '../types'
import { CATALOG_OPTIONS, useRelease } from './catalog-queries'

/** The tracks of a record, and the state of their read while there are none. */
export type TracksRead = {
	tracks: readonly Track[] | undefined
	isError: boolean
	failureCount: number
	/** Reads the tracks again after a failure. */
	retry: () => void
}

/** The tracks of a record of the page. A visitor reads them through the shared collection, because the catalog answers only its owner. */
export function useRecordTracks({ id, releaseId }: VinylRecord): TracksRead {
	const sharedId = useSharedId()

	const release = useRelease(sharedId === undefined ? releaseId : undefined)

	const shared = useQuery({
		...CATALOG_OPTIONS,
		queryKey: ['shared', sharedId, 'tracks', id],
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
