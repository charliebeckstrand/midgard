'use client'

import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import { PHOTO_REFRESH, seededQuery } from 'shared/queries'
import {
	createRecord,
	fetchRecord,
	fetchRecords,
	removeRecords,
	saveRecord,
} from '../api/records-api'
import { fetchSharedRecords } from '../api/shared-api'
import { useServerLists } from '../hooks/use-server-lists'
import { useSharedId } from '../hooks/use-shared-id'
import type { FullRecord, RecordChange, SavedTracks, VinylRecord } from '../types'
import { recordDraft } from '../utilities/record-draft'
import { releaseDraft } from '../utilities/release-draft'
import { readRelease } from './catalog-queries'
import { useHeld } from './use-held'

/** The query keys, in one place, so a reader and a writer name the same entry. The tracks are apart from the list, so a new read of the list does not wait for them. */
export const recordKeys = {
	list: ['records'] as const,
	add: ['records', 'add'] as const,
	tracks: ['tracks'] as const,
	shared: (id: string) => ['shared', id, 'records'] as const,
	sharedTracks: (id: string) => ['shared', id, 'tracks'] as const,
}

/** The scope of each save of a stored record, so one runs at a time. */
export const SAVE_SCOPE = { id: 'save-record' }

/** The key of the records on the page: those of the user, or of the collection that the page shares. */
function useListKey() {
	const sharedId = useSharedId()

	return sharedId === undefined ? recordKeys.list : recordKeys.shared(sharedId)
}

/** Each record of the collection on the page. `initial` is the list that the page read on the server (see `seededQuery`). */
export function useRecords(initial: Seed<VinylRecord[]>) {
	const sharedId = useSharedId()

	return useQuery({
		queryKey: useListKey(),
		queryFn: ({ signal }) =>
			sharedId === undefined ? fetchRecords(signal) : fetchSharedRecords(sharedId, signal),
		refetchInterval: PHOTO_REFRESH,
		...seededQuery(initial),
	})
}

/** The records that the collection holds now, for a component outside it, such as the search (see {@link useHeld}). */
export function useHeldRecords(): VinylRecord[] | undefined {
	return useHeld(useListKey(), useServerLists()?.records.data)
}

/** A record as the list holds it. */
function listed({ tracks: _tracks, ...record }: FullRecord): VinylRecord {
	return record
}

/** A pressing of the catalog that goes into the collection, and the folder that it goes into. */
export type RecordAdd = { releaseId: string; folderId?: string }

/**
 * Adds a pressing of the catalog. It puts the stored record first in the cached
 * list, and its tracks in the cached tracks.
 *
 * The add needs all that the catalog tells about the pressing, and the list to
 * put the record in. It waits for the two, so a user can add a pressing before
 * the page has them.
 */
export function useAddRecord() {
	const client = useQueryClient()

	return useMutation({
		mutationKey: recordKeys.add,
		mutationFn: async ({ releaseId, folderId }: RecordAdd) => {
			const [release] = await Promise.all([
				readRelease(client, releaseId),
				client.ensureQueryData({ queryKey: recordKeys.list, queryFn: () => fetchRecords() }),
			])

			return createRecord({ ...releaseDraft(release), folderId })
		},
		onSuccess: (record) => {
			const { id, tracks } = record

			if (tracks.length > 0) {
				client.setQueryData<SavedTracks[]>(
					recordKeys.tracks,
					(saved) => saved && [...saved, { id, tracks }],
				)
			}

			client.setQueryData<VinylRecord[]>(
				recordKeys.list,
				(records) => records && [listed(record), ...records],
			)
		},
	})
}

/**
 * Whether an add of a pressing runs. It can wait for the catalog for minutes, so
 * the reader can leave the album and open it again in that time.
 */
export function useIsAdding(releaseId: string | undefined): boolean {
	const adds = useIsMutating({
		mutationKey: recordKeys.add,
		predicate: ({ state }) => (state.variables as RecordAdd).releaseId === releaseId,
	})

	return adds > 0
}

/** A change to a stored record. */
export type RecordSave = { id: string; change: RecordChange }

/**
 * Changes some fields of a record, and writes the stored record into the cache.
 *
 * Mimir replaces a record as a whole, so a save reads the record first and sends
 * each field that does not change. Thus a rating does not undo an edit from a
 * second device. One save runs at a time, so each one reads what the last one
 * stored.
 *
 * @param inlineError - Whether the caller shows the error of a save. Else a toast shows it.
 */
export function useSaveRecord({ inlineError = false }: { inlineError?: boolean } = {}) {
	const client = useQueryClient()

	return useMutation({
		scope: SAVE_SCOPE,
		meta: { inlineError },
		mutationFn: async ({ id, change }: RecordSave) =>
			saveRecord(id, { ...recordDraft(await fetchRecord(id)), ...change }),
		onSuccess: (record) => {
			client.setQueryData<VinylRecord[]>(recordKeys.list, (records) =>
				records?.map((held) => (held.id === record.id ? listed(record) : held)),
			)
		},
	})
}

/** Removes records, and takes them out of the cached list. */
export function useRemoveRecords() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: (ids: string[]) => removeRecords(ids),
		onSuccess: (_result, ids) => {
			client.setQueryData<VinylRecord[]>(recordKeys.list, (records) =>
				records?.filter((record) => !ids.includes(record.id)),
			)
		},
	})
}
