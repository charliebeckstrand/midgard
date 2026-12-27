'use client'

import { notifyManager, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import type { Seed } from 'shared/queries'
import { PHOTO_REFRESH, seededQuery } from 'shared/queries'
import {
	createRecord,
	fetchRecord,
	fetchRecords,
	removeRecords,
	saveRecord,
} from '../api/records-api'
import type { FullRecord, RecordChange, RecordDraft, VinylRecord } from '../types'
import { recordDraft } from '../utilities/record-draft'

/** The query keys, in one place, so a reader and a writer name the same entry. */
export const recordKeys = {
	list: ['records'] as const,
	one: (id: string) => ['records', id] as const,
}

/** Each record of the collection. `initial` is the list that the page read on the server (see `seededQuery`). */
export function useRecords(initial: Seed<VinylRecord[]>) {
	return useQuery({
		queryKey: recordKeys.list,
		queryFn: ({ signal }) => fetchRecords(signal),
		refetchInterval: PHOTO_REFRESH,
		...seededQuery(initial),
	})
}

/**
 * The records that the collection holds now, for a component outside it, such as
 * the search. The result is `undefined` until the page has the list. The hook
 * reads the cached list of {@link useRecords} and never asks for one. A second
 * query on that entry would take the place of its options, and with them the
 * seed, so a visit after Back would start with an old list.
 */
export function useHeldRecords(): VinylRecord[] | undefined {
	const client = useQueryClient()

	return useSyncExternalStore(
		// The cache can report a change during a render, so the batch waits for the end of it.
		(onChange) => client.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
		() => client.getQueryData<VinylRecord[]>(recordKeys.list),
		() => undefined,
	)
}

/** One record with its tracks. */
export function useRecord(id: string) {
	return useQuery({
		queryKey: recordKeys.one(id),
		queryFn: ({ signal }) => fetchRecord(id, signal),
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
