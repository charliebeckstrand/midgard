'use client'

import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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

const listQuery = queryOptions({
	queryKey: recordKeys.list,
	queryFn: ({ signal }) => fetchRecords(signal),
	// The page seeds the entry at each visit, so a visit does not start with the last one.
	gcTime: 0,
})

/** Each record of the collection. `initial` is the list that the page read on the server (see `seededQuery`). */
export function useRecords(initial: Seed<VinylRecord[]>) {
	return useQuery({ ...listQuery, ...seededQuery(initial) })
}

/**
 * The records that the collection holds, for a component outside it, such as
 * the search. The list is empty until the page has it. The collection keeps the
 * list fresh, so a component that opens does not read it again.
 */
export function useHeldRecords(): VinylRecord[] {
	return useQuery({ ...listQuery, refetchOnMount: false }).data ?? []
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
