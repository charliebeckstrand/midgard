'use client'

import type { QueryClient } from '@tanstack/react-query'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Seed } from 'shared/queries'
import { seededQuery } from 'shared/queries'
import { createFolder, fetchFolders, removeFolder, renameFolder } from '../api/folders-api'
import { fetchRecords, moveRecords } from '../api/records-api'
import { fetchSharedFolders } from '../api/shared-api'
import { useServerLists } from '../hooks/use-server-lists'
import { useSharedId } from '../hooks/use-shared-id'
import type { VinylFolder, VinylRecord } from '../types'
import { NO_FOLDER, recordsIn, sortFolders } from '../utilities/folders'
import { succeeds } from '../utilities/succeeds'
import { sendInParts } from './in-parts'
import { recordKeys } from './records-queries'
import { REFRESH_TIME } from './refresh-time'
import { useHeld } from './use-held'

/** The keys of the folders, in one place, so a reader and a writer name the same entry. */
export const folderKeys = {
	list: ['folders'] as const,
	shared: (id: string) => ['shared', id, 'folders'] as const,
}

/** The key of the folders on the page: those of the user, or of the collection that the page shares. */
function useListKey() {
	const sharedId = useSharedId()

	return sharedId === undefined ? folderKeys.list : folderKeys.shared(sharedId)
}

/** Each folder of the collection on the page, by name. `initial` is the list that the page read on the server (see `seededQuery`). */
export function useFolders(initial: Seed<VinylFolder[]>) {
	const sharedId = useSharedId()

	return useQuery({
		queryKey: useListKey(),
		queryFn: ({ signal }) =>
			sharedId === undefined ? fetchFolders(signal) : fetchSharedFolders(sharedId, signal),
		refetchInterval: REFRESH_TIME,
		...seededQuery(initial),
	})
}

/** The folders that the collection holds now, for a component outside it (see {@link useHeld}). */
export function useHeldFolders(): VinylFolder[] | undefined {
	return useHeld(useListKey(), useServerLists()?.folders.data)
}

/** Changes the cached folders, when the page has them, and keeps them by name. */
function changeFolders(client: QueryClient, change: (folders: VinylFolder[]) => VinylFolder[]) {
	client.setQueryData<VinylFolder[]>(
		folderKeys.list,
		(folders) => folders && sortFolders(change(folders)),
	)
}

/** Records and the folder that they go to, or `null` for none. */
export type RecordMove = { records: readonly VinylRecord[]; folderId: string | null }

/**
 * Moves records on Discogs and in the cached list. Discogs finds a copy by its
 * present folder, and an Undo has the records as they were before a move. So the
 * folder of each one comes from the list. The toast of the Undo stays when the
 * user leaves the collection and the cache drops the list, so this then reads it
 * again. A failure also reads it again.
 */
async function moveAll(client: QueryClient, { records, folderId }: RecordMove): Promise<void> {
	const held = await client.ensureQueryData({
		queryKey: recordKeys.list,
		queryFn: () => fetchRecords(),
	})

	const present = new Map(held.map((record) => [record.id, record]))

	const moves = sendInParts(
		records.map((record) => present.get(record.id) ?? record),
		(part) => moveRecords(part, folderId),
		(part) => {
			const ids = new Set(part.map(({ id }) => id))

			client.setQueryData<VinylRecord[]>(recordKeys.list, (held) =>
				held?.map((record) =>
					ids.has(record.id) ? { ...record, folderId: folderId ?? undefined } : record,
				),
			)
		},
	)

	try {
		await moves
	} catch (error) {
		void client.invalidateQueries({ queryKey: recordKeys.list, exact: true })

		throw error
	}
}

/** Moves records to a folder, or out of any. */
export function useMoveRecords() {
	const client = useQueryClient()

	return useMutation({ mutationFn: (move: RecordMove) => moveAll(client, move) })
}

/** Makes a folder on Discogs and in the cached list. */
async function addFolder(client: QueryClient, name: string): Promise<VinylFolder> {
	const folder = await createFolder(name)

	changeFolders(client, (folders) => [...folders, folder])

	return folder
}

/** A new folder, and the records that move into it. */
export type FolderDraft = { name: string; records: readonly VinylRecord[] }

/** What an add did: the new folder, and whether each record of the draft is in it. */
export type AddedFolder = { folder: VinylFolder; moved: boolean }

/**
 * Adds a folder, and moves the records of the draft into it. The form shows the
 * error of the folder. After the folder is there, a move that fails is no error
 * of the form, because a second try would make a second folder.
 */
export function useAddFolder() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: async ({ name, records }: FolderDraft): Promise<AddedFolder> => {
			const folder = await addFolder(client, name)

			const moved = await succeeds(moveAll(client, { records, folderId: folder.id }))

			return { folder, moved }
		},
	})
}

/** Gives a folder a new name. The form shows the error. */
export function useRenameFolder() {
	const client = useQueryClient()

	return useMutation({
		meta: { inlineError: true },
		mutationFn: (folder: VinylFolder) => renameFolder(folder),
		onSuccess: (_result, renamed) =>
			changeFolders(client, (folders) =>
				folders.map((folder) => (folder.id === renamed.id ? renamed : folder)),
			),
	})
}

/** Removes a folder. Its records stay, in no folder. They move out first, because Discogs refuses to remove a folder with a record. */
export function useRemoveFolder() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: async ({
			folder: { id },
			records,
		}: {
			folder: VinylFolder
			records: readonly VinylRecord[]
		}) => {
			await moveAll(client, { records, folderId: null })

			await removeFolder(id)

			changeFolders(client, (folders) => folders.filter((folder) => folder.id !== id))
		},
	})
}

/**
 * Makes a removed folder again, with its old records. A record that the user
 * moved to another folder since then stays there. The folder gets a new id,
 * because Discogs gives each folder its id. When a folder has the name, the
 * records go into it, so a second try after a failed move makes no second folder.
 *
 * The toast that asks for this stays when the user leaves the collection, and
 * the cache drops the two lists. This then reads them again and keeps them, so
 * the collection has the folder when the user goes back.
 */
export function useRestoreFolder() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: async ({ name, records }: FolderDraft) => {
			const [held, folders] = await Promise.all([
				client.ensureQueryData({ queryKey: recordKeys.list, queryFn: () => fetchRecords() }),
				client.ensureQueryData({ queryKey: folderKeys.list, queryFn: () => fetchFolders() }),
			])

			const ids = new Set(records.map(({ id }) => id))

			const loose = recordsIn(NO_FOLDER, held).filter(({ id }) => ids.has(id))

			const folder =
				folders.find((folder) => folder.name === name) ?? (await addFolder(client, name))

			await moveAll(client, { records: loose, folderId: folder.id })
		},
	})
}
