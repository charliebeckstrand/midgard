'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { fetchTracks, saveTracks } from '../api/records-api'
import { fetchSharedTracks } from '../api/shared-api'
import { useSharedId } from '../hooks/use-shared-id'
import type { SavedTracks, Track, VinylRecord } from '../types'
import { inCatalog } from '../utilities/in-catalog'
import { recordTracksQuery, sharedTracksQuery } from './catalog-queries'
import { SAVE_SCOPE, recordKeys } from './records-queries'

/**
 * The tracks of each record of the collection on the page that keeps any. One
 * read gives them all, so the drawer of a record opens with its tracks. The
 * answer is large and seldom changes, so it stays fresh for an hour.
 */
export function useSavedTracks() {
	const sharedId = useSharedId()

	return useQuery({
		queryKey: sharedId === undefined ? recordKeys.tracks : recordKeys.sharedTracks(sharedId),
		queryFn: ({ signal }) =>
			sharedId === undefined ? fetchTracks(signal) : fetchSharedTracks(sharedId, signal),
		staleTime: 60 * 60 * 1000,
	})
}

/** The tracks of a record, and the state of their read while there are none. */
export type TracksRead = {
	tracks: readonly Track[] | undefined
	isError: boolean
	failureCount: number
}

/**
 * The tracks of a record: those that the collection keeps, or else those that
 * the catalog has. A record that the catalog does not have gives none.
 */
export function useRecordTracks(record: VinylRecord): TracksRead {
	const sharedId = useSharedId()

	const saved = useSavedTracks()

	const kept = saved.data?.find(({ id }) => id === record.id)?.tracks

	const { data, isError, failureCount } = useQuery<Track[]>({
		...(sharedId === undefined
			? recordTracksQuery(record)
			: sharedTracksQuery(sharedId, record.id)),
		// A read of the collection that fails leaves the catalog.
		enabled: kept === undefined && !saved.isPending && inCatalog(record),
	})

	return { tracks: kept ?? data, isError, failureCount }
}

/** Saves the tracks that the catalog has for a record of the user. With none, it only puts that in the cache, so the page does not ask for them again. */
function useSaveTracks() {
	const client = useQueryClient()

	return useMutation({
		// A save of a record sends its tracks too, so it must not start before this one ends.
		scope: SAVE_SCOPE,
		// The user did not ask for this save, so no toast tells of its failure.
		meta: { inlineError: true },
		mutationFn: async ({ id, tracks }: SavedTracks) => {
			if (tracks.length > 0) await saveTracks(id, tracks)
		},
		onSuccess: (_result, saved) => {
			client.setQueryData<SavedTracks[]>(recordKeys.tracks, (held) => held && [...held, saved])
		},
	})
}

/**
 * Reads and saves the tracks of each of `records` that the collection keeps none
 * for, such as those of an import. It takes one record after the other, because
 * MusicBrainz takes one request each second. A record that fails waits for the
 * next mount.
 */
export function useFillTracks(records: readonly VinylRecord[]) {
	const { data: saved, isFetching } = useSavedTracks()

	const { mutate } = useSaveTracks()

	const [failedIds, setFailedIds] = useState<readonly string[]>([])

	const done = new Set([...(saved ?? []).map(({ id }) => id), ...failedIds])

	// A new read of the saved tracks, such as that after a restore, can have those of the next record.
	const next = isFetching
		? undefined
		: saved && records.find((record) => inCatalog(record) && !done.has(record.id))

	const { data: tracks, isError } = useQuery({
		...recordTracksQuery(next ?? {}, true),
		enabled: next !== undefined,
	})

	const id = next?.id

	if (id !== undefined && isError) setFailedIds([...failedIds, id])

	useEffect(() => {
		if (id === undefined || tracks === undefined) return

		mutate({ id, tracks }, { onError: () => setFailedIds((ids) => [...ids, id]) })
	}, [id, tracks, mutate])
}
