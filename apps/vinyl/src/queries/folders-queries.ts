'use client'

import type { QueryClient } from '@tanstack/react-query'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import { seededQuery } from 'shared/queries'
import {
	createFolder,
	fetchFolders,
	moveRecords,
	orderFolders,
	removeFolder,
	renameFolder,
} from '../api/folders-api'
import { fetchRecords } from '../api/records-api'
import { fetchSharedFolders } from '../api/shared-api'
import { useServerLists } from '../hooks/use-server-lists'
import { useSharedId } from '../hooks/use-shared-id'
import type { FolderDraft, VinylFolder, VinylRecord } from '../types'
import { recordKeys } from './records-queries'
import { useHeld } from './use-held'

/** The keys of the folders, in one place, so a reader and a writer name the same entry. */
export const folderKeys = {
	list: ['folders'] as const,
	order: ['folder-order'] as const,
	shared: (id: string) => ['shared', id, 'folders'] as const,
}

/** The key of the folders on the page: those of the user, or of the collection that the page shares. */
function useListKey() {
	const sharedId = useSharedId()

	return sharedId === undefined ? folderKeys.list : folderKeys.shared(sharedId)
}

/** Each folder of the collection on the page, in the order of its owner. `initial` is the list that the page read on the server (see `seededQuery`). */
export function useFolders(initial: Seed<VinylFolder[]>) {
	const sharedId = useSharedId()

	return useQuery({
		queryKey: useListKey(),
		queryFn: ({ signal }) =>
			sharedId === undefined ? fetchFolders(signal) : fetchSharedFolders(sharedId, signal),
		...seededQuery(initial),
	})
}

/** The folders that the collection holds now, for a component outside it (see {@link useHeld}). */
export function useHeldFolders(): VinylFolder[] | undefined {
	return useHeld(useListKey(), useServerLists()?.folders.data)
}

/** Changes the cached folders, when the page has them. */
function changeFolders(client: QueryClient, change: (folders: VinylFolder[]) => VinylFolder[]) {
	client.setQueryData<VinylFolder[]>(folderKeys.list, (folders) => folders && change(folders))
}

/** Puts the cached records that match in a folder, or in none. */
function refileRecords(
	client: QueryClient,
	matches: (record: VinylRecord) => boolean,
	folderId: string | undefined,
) {
	client.setQueryData<VinylRecord[]>(recordKeys.list, (records) =>
		records?.map((record) => (matches(record) ? { ...record, folderId } : record)),
	)
}

/** Adds a folder after the others, and moves the records of the draft into it. The form shows the error. */
export function useAddFolder() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: (draft: FolderDraft) => createFolder(draft),
		onSuccess: (folder, { recordIds = [] }) => {
			changeFolders(client, (folders) => [...folders, folder])

			refileRecords(client, ({ id }) => recordIds.includes(id), folder.id)
		},
	})
}

/** Gives a folder a new name. The form shows the error. */
export function useRenameFolder() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: (folder: VinylFolder) => renameFolder(folder),
		onSuccess: (stored) =>
			changeFolders(client, (folders) =>
				folders.map((folder) => (folder.id === stored.id ? stored : folder)),
			),
	})
}

/**
 * Puts the folders in an order. The cache takes the order before the request
 * answers, so the row stays where the user drops it.
 *
 * Each step of a keyboard move is a mutation. The mutations share one scope, so
 * their requests run one at a time, in the order of the moves. The last one
 * reads the folders again, and no sooner, because that read would undo a move in
 * flight. It also gives back the stored order after a request that failed.
 */
export function useOrderFolders() {
	const client = useQueryClient()

	return useMutation({
		scope: { id: 'folder-order' },
		mutationKey: folderKeys.order,
		mutationFn: (folders: VinylFolder[]) => orderFolders(folders.map(({ id }) => id)),
		onMutate: async (folders) => {
			// A read that lands after the move would overwrite it.
			await client.cancelQueries({ queryKey: folderKeys.list })

			changeFolders(client, () => folders)
		},
		onSettled: () => {
			if (client.isMutating({ mutationKey: folderKeys.order }) === 1) {
				void client.invalidateQueries({ queryKey: folderKeys.list })
			}
		},
	})
}

/** Removes a folder. Its records stay, in no folder. */
export function useRemoveFolder() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: ({ id }: VinylFolder) => removeFolder(id),
		onSuccess: (_result, { id }) => {
			changeFolders(client, (folders) => folders.filter((folder) => folder.id !== id))

			refileRecords(client, ({ folderId }) => folderId === id, undefined)
		},
	})
}

/** A folder that the user removed: its name, its place, and the records that it had. */
export type RemovedFolder = { name: string; index: number; recordIds: string[] }

/**
 * Makes a removed folder again, in its old place, with its old records. A record
 * that the user moved to another folder since then stays there. The folder gets
 * a new id, because Mimir gives each folder its id. Its place is a request of its
 * own, so a failure there does not ask the user to make the folder again.
 *
 * The toast that asks for this stays when the user leaves the collection, and
 * the cache drops the two lists. This then reads them again and keeps them, so
 * the collection has the folder when the user goes back.
 */
export function useRestoreFolder() {
	const client = useQueryClient()

	const { mutate: order } = useOrderFolders()

	return useMutation({
		mutationFn: async ({ name, recordIds }: RemovedFolder) => {
			const [records, folders] = await Promise.all([
				client.ensureQueryData({ queryKey: recordKeys.list, queryFn: () => fetchRecords() }),
				client.ensureQueryData({ queryKey: folderKeys.list, queryFn: () => fetchFolders() }),
			])

			const loose = records.filter(({ id, folderId }) => recordIds.includes(id) && !folderId)

			const folder = await createFolder({ name, recordIds: loose.map(({ id }) => id) })

			return { folder, folders }
		},
		onSuccess: ({ folder, folders }, { index, recordIds }) => {
			refileRecords(client, ({ id, folderId }) => recordIds.includes(id) && !folderId, folder.id)

			// The list can change while the request runs, such as by the Undo of another deletion.
			const others = client.getQueryData<VinylFolder[]>(folderKeys.list) ?? folders

			const next = others.toSpliced(index, 0, folder)

			// The order writes the cache one step later, and another answer can come before that.
			changeFolders(client, () => next)

			order(next)
		},
	})
}

/** Records and the folder that they go to, or `null` for none. */
export type RecordMove = { ids: string[]; folderId: string | null }

/** Moves records to a folder, or out of any. */
export function useMoveRecords() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: ({ ids, folderId }: RecordMove) => moveRecords(ids, folderId),
		onSuccess: (_result, { ids, folderId }) =>
			refileRecords(client, ({ id }) => ids.includes(id), folderId ?? undefined),
	})
}
