'use client'

import type { QueryClient } from '@tanstack/react-query'
import { useIsMutating, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import { seededQuery } from 'shared/queries'
import { createRecord, fetchRecords, removeRecords, saveRecord } from '../api/records-api'
import { fetchSharedRecords } from '../api/shared-api'
import { useServerLists } from '../hooks/use-server-lists'
import { useSharedId } from '../hooks/use-shared-id'
import type { RecordChange, VinylRecord } from '../types'
import { releaseRecord } from '../utilities/release-record'
import { readRelease } from './catalog-queries'
import { sendInParts } from './in-parts'
import { REFRESH_TIME } from './refresh-time'
import { useHeld } from './use-held'

/** The query keys, in one place, so a reader and a writer name the same entry. */
export const recordKeys = {
	list: ['records'] as const,
	add: ['records', 'add'] as const,
	shared: (id: string) => ['shared', id, 'records'] as const,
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
		refetchInterval: REFRESH_TIME,
		...seededQuery(initial),
	})
}

/**
 * The cached list for a change of it, or a new read when the cache has none or a
 * change that failed made it old.
 */
export function readHeldRecords(client: QueryClient): Promise<VinylRecord[]> {
	return client.fetchQuery({
		queryKey: recordKeys.list,
		queryFn: () => fetchRecords(),
		staleTime: Number.POSITIVE_INFINITY,
	})
}

/** A move, a save, or a removal of existing records runs before the next one starts. */
export const recordWriteScope = { id: 'record-write' }

/**
 * Discogs finds a copy by its present folder, not the folder of an old menu or form.
 * If the list has no such copy, the request uses the old reference and Discogs can refuse it.
 */
export async function readPresentRecords(
	client: QueryClient,
	records: readonly VinylRecord[],
): Promise<VinylRecord[]> {
	if (records.length === 0) return []

	const held = await readHeldRecords(client)

	const present = new Map(held.map((record) => [record.id, record]))

	return records.map((record) => present.get(record.id) ?? record)
}

/** The records that the collection holds now, for a component outside it, such as the search (see {@link useHeld}). */
export function useHeldRecords(): VinylRecord[] | undefined {
	return useHeld(useListKey(), useServerLists()?.records.data)
}

/** The record of the collection on the page with this id, or `undefined` when it has none. */
export function useHeldRecord(id: string | null | undefined): VinylRecord | undefined {
	return useHeldRecords()?.find((record) => record.id === id)
}

/** A pressing of the catalog that goes into the collection, and the folder that it goes into. */
export type RecordAdd = { releaseId: string; folderId?: string }

/**
 * Adds a pressing of the catalog and puts it first unless a refresh already found the copy.
 *
 * Discogs answers an add with only the id of the copy, and a read of the list a
 * moment later can miss it. So the record comes from the pressing in the
 * catalog. The add waits for that and for the list, so a user can add a pressing
 * before the page has them.
 */
export function useAddRecord() {
	const client = useQueryClient()

	return useMutation({
		mutationKey: recordKeys.add,
		mutationFn: async ({ releaseId, folderId }: RecordAdd) => {
			const [release, held] = await Promise.all([
				readRelease(client, releaseId),
				readHeldRecords(client),
			])

			const id = await createRecord({ releaseId, folderId })

			// A refresh or a save can finish while the add waits for Discogs.
			const current = client.getQueryData<VinylRecord[]>(recordKeys.list)

			const added = current?.find((record) => record.id === id)

			if (added) return added

			// If the last copy left during the add, use the rating from the start of the add.
			const sameRelease = (record: VinylRecord) => record.releaseId === releaseId

			const copy = current?.find(sameRelease) ?? held.find(sameRelease)

			const record = releaseRecord(release, {
				id,
				folderId,
				createdAt: new Date().toISOString(),
				// Discogs gives a new copy the rating of the release.
				rating: copy?.rating ?? 0,
			})

			if (current) client.setQueryData(recordKeys.list, [record, ...current])

			return record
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
export type RecordSave = { record: VinylRecord; change: RecordChange }

/** `record` after a save of `change` to `saved`. A rating is that of the release, so each copy of it changes. */
function changed(record: VinylRecord, { record: saved, change }: RecordSave): VinylRecord {
	const { rating = record.rating, ...copy } = change

	if (record.id === saved.id) return { ...record, ...copy, rating }

	return record.releaseId === saved.releaseId ? { ...record, rating } : record
}

/**
 * Changes some fields of a record, on Discogs and in the cached list. One save
 * runs at a time, so the last press on the stars is the one that stays. Each one waits for earlier moves and removals.
 * A save can fail after Discogs writes some fields. On failure, an open collection reads the list again.
 *
 * @param inlineError - Whether the caller shows the error of a save. Else a toast shows it.
 */
export function useSaveRecord({ inlineError = false }: { inlineError?: boolean } = {}) {
	const client = useQueryClient()

	return useMutation({
		scope: recordWriteScope,
		meta: { inlineError },
		mutationFn: async ({ record, change }: RecordSave) => {
			const [present = record] = await readPresentRecords(client, [record])

			await saveRecord(present, change)
		},
		onSuccess: (_result, save) => {
			client.setQueryData<VinylRecord[]>(recordKeys.list, (records) =>
				records?.map((held) => changed(held, save)),
			)
		},
		onError: () => client.invalidateQueries({ queryKey: recordKeys.list, exact: true }),
	})
}

/** Removes records, and takes them out of the cached list. A failure reads the list again. */
export function useRemoveRecords() {
	const client = useQueryClient()

	return useMutation({
		scope: recordWriteScope,
		mutationFn: async (records: readonly VinylRecord[]) =>
			sendInParts(await readPresentRecords(client, records), removeRecords, (removed) => {
				const ids = new Set(removed.map(({ id }) => id))

				client.setQueryData<VinylRecord[]>(recordKeys.list, (held) =>
					held?.filter(({ id }) => !ids.has(id)),
				)
			}),
		onError: () => client.invalidateQueries({ queryKey: recordKeys.list, exact: true }),
	})
}
