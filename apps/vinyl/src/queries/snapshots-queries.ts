'use client'

import type { QueryClient } from '@tanstack/react-query'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchSnapshots, removeSnapshot, restoreSnapshot } from '../api/snapshots-api'
import type { VinylSnapshot } from '../types'
import { folderKeys } from './folders-queries'
import { recordKeys } from './records-queries'

/** The key of the snapshots. */
const SNAPSHOTS = ['snapshots'] as const

/** The scope of an import, of its Undo, and of a change with a snapshot. Each one changes many records or the snapshots, so one runs at a time. */
export const COLLECTION_SCOPE = { id: 'collection' }

/** Reads the records, the folders, and the snapshots again. It ends when the page has them. */
export async function refreshCollection(client: QueryClient) {
	await Promise.all(
		[recordKeys.list, folderKeys.list, SNAPSHOTS].map((queryKey) =>
			client.invalidateQueries({ queryKey }),
		),
	)
}

/** Each snapshot of the collection, the newest first. */
export function useSnapshots() {
	return useQuery({ queryKey: SNAPSHOTS, queryFn: ({ signal }) => fetchSnapshots(signal) })
}

/** Puts a snapshot in the place of the collection, and gives back a snapshot of what it replaced, for an Undo. */
export function useRestoreSnapshot() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: ({ id }: VinylSnapshot) => restoreSnapshot(id),
		scope: COLLECTION_SCOPE,
		onSettled: () => {
			// The records are other ones now. The toast does not wait for their tracks.
			void client.invalidateQueries({ queryKey: recordKeys.tracks })

			return refreshCollection(client)
		},
	})
}

/** Removes a snapshot for good. It ends when the list has the snapshots that are left. */
export function useRemoveSnapshot() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: ({ id }: VinylSnapshot) => removeSnapshot(id),
		scope: COLLECTION_SCOPE,
		onSettled: () => client.invalidateQueries({ queryKey: SNAPSHOTS }),
	})
}
