'use client'

import { notifyManager, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import type { Seed } from 'shared/queries'
import { seededQuery } from 'shared/queries'
import { createRecord, fetchRecord, fetchRecords, removeRecords } from '../api/records-api'
import type { FullRecord, Release, VinylRecord } from '../types'
import { releaseDraft } from '../utilities/release-draft'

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
		...seededQuery(initial),
	})
}

/** The list before the page has the records. */
const NO_RECORDS: readonly VinylRecord[] = []

/**
 * The records that the collection holds now, for a component outside it, such as
 * the search. It reads the cached list of {@link useRecords} and never asks for
 * one. A second query on that entry would take the place of its options, and
 * with them the seed, so a visit after Back would start with an old list.
 */
export function useHeldRecords(): readonly VinylRecord[] {
	const client = useQueryClient()

	return useSyncExternalStore(
		// The cache can report a change during a render, so the batch waits for the end of it.
		(onChange) => client.getQueryCache().subscribe(notifyManager.batchCalls(onChange)),
		() => client.getQueryData<VinylRecord[]>(recordKeys.list) ?? NO_RECORDS,
		() => NO_RECORDS,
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

/** Adds a pressing of the catalog, and puts the stored record first in the cached list. */
export function useAddRecord() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: (release: Release) => createRecord(releaseDraft(release)),
		onSuccess: (record) => {
			client.setQueryData(recordKeys.one(record.id), record)

			client.setQueryData<VinylRecord[]>(
				recordKeys.list,
				(records) => records && [listed(record), ...records],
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
