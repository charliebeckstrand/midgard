'use client'

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import { PHOTO_REFRESH, seededQuery } from 'shared/queries'
import {
	createRecord,
	fetchRecord,
	fetchRecords,
	removeRecords,
	saveRecord,
} from '../api/records-api'
import { fetchSharedRecord, fetchSharedRecords } from '../api/shared-api'
import { useSharedId } from '../hooks/use-shared-id'
import type { FullRecord, RecordChange, RecordDraft, VinylRecord } from '../types'
import { recordDraft } from '../utilities/record-draft'
import { useHeld } from './use-held'

/** The query keys, in one place, so a reader and a writer name the same entry. */
export const recordKeys = {
	list: ['records'] as const,
	one: (id: string) => ['records', id] as const,
	shared: (id: string) => ['shared', id, 'records'] as const,
	sharedOne: (id: string, recordId: string) => ['shared', id, 'records', recordId] as const,
}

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
	return useHeld<VinylRecord[]>(useListKey())
}

/** One record with its tracks. */
export function useRecord(id: string) {
	const sharedId = useSharedId()

	return useQuery({
		queryKey: sharedId === undefined ? recordKeys.one(id) : recordKeys.sharedOne(sharedId, id),
		queryFn: ({ signal }) =>
			sharedId === undefined ? fetchRecord(id, signal) : fetchSharedRecord(sharedId, id, signal),
	})
}

/** A record as the list holds it. */
function listed({ tracks: _tracks, ...record }: FullRecord): VinylRecord {
	return record
}

/** Adds a record, and puts the stored one first in the cached list. */
export function useAddRecord() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: (draft: RecordDraft) => createRecord(draft),
		onSuccess: (record) => {
			client.setQueryData(recordKeys.one(record.id), record)

			client.setQueryData<VinylRecord[]>(
				recordKeys.list,
				(records) => records && [listed(record), ...records],
			)
		},
	})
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
		scope: { id: 'save-record' },
		meta: { inlineError },
		mutationFn: async ({ id, change }: RecordSave) =>
			saveRecord(id, { ...recordDraft(await fetchRecord(id)), ...change }),
		onSuccess: (record) => {
			client.setQueryData(recordKeys.one(record.id), record)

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
