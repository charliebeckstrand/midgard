'use client'

import type { QueryClient } from '@tanstack/react-query'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createFolder, fetchFolders, removeFolder } from '../api/folders-api'
import { fetchRecords, importRecords, removeRecords } from '../api/records-api'
import type { VinylFolder } from '../types'
import type { ImportEntry } from '../utilities/import-records'
import { importDraft, leaveOutHeld, splitImport } from '../utilities/import-records'
import { folderKeys } from './folders-queries'
import { recordKeys } from './records-queries'

/** What an import added: the ids of its records, and those of the folders that it made. */
export type ImportResult = { recordIds: string[]; folderIds: string[] }

/** Reads the records and the folders again. It ends when the page has them. */
async function refresh(client: QueryClient) {
	await Promise.all([
		client.invalidateQueries({ queryKey: recordKeys.list }),
		client.invalidateQueries({ queryKey: folderKeys.list }),
	])
}

function folderKey(name: string): string {
	return name.trim().toLowerCase()
}

/** What one try of an import takes. */
type ImportTry = {
	/** Each vinyl record of the file. */
	entries: readonly ImportEntry[]
	/** What the tries of this import added. A try writes each id here at once, so a failure loses none, and Undo takes back each one. */
	added: ImportResult
}

/** The id of the folder of each name, by its key. It makes each folder that the user does not have. */
async function makeFolders(
	names: readonly string[],
	folders: readonly VinylFolder[],
	added: ImportResult,
) {
	const ids = new Map(folders.map(({ id, name }) => [folderKey(name), id]))

	for (const name of names) {
		if (ids.has(folderKey(name))) continue

		const { id } = await createFolder({ name })

		ids.set(folderKey(name), id)

		added.folderIds.push(id)
	}

	return ids
}

/**
 * Adds the records that the collection does not have, each one in its folder.
 * It reads the collection first, because an earlier try can have added some of
 * them.
 */
async function sendImport({ entries, added }: ImportTry): Promise<ImportResult> {
	const [held, folders] = await Promise.all([fetchRecords(), fetchFolders()])

	const left = leaveOutHeld(entries, held)

	const folderIds = await makeFolders(
		left.flatMap(({ record }) => record.folder ?? []),
		folders,
		added,
	)

	const drafts = left.map((entry) => ({
		...importDraft(entry),
		folderId: folderIds.get(folderKey(entry.record.folder ?? '')),
	}))

	for (const part of splitImport(drafts)) added.recordIds.push(...(await importRecords(part)))

	return added
}

/** Adds the records of a file to the collection. `onImported` fires when the page has them, also after the component is gone. */
export function useImportRecords(onImported: (result: ImportResult) => void) {
	const client = useQueryClient()

	return useMutation({
		mutationFn: sendImport,
		// One import runs at a time, so that the next one knows what the last one added.
		scope: { id: 'import' },
		onSettled: async (result) => {
			await refresh(client)

			if (result !== undefined) onImported(result)
		},
	})
}

/** Takes an import back: its records, and the folders that it made and that the user still has. */
export function useUndoImport() {
	const client = useQueryClient()

	return useMutation({
		mutationFn: async ({ recordIds, folderIds }: ImportResult) => {
			await removeRecords(recordIds)

			const folders = folderIds.length === 0 ? [] : await fetchFolders()

			for (const { id } of folders) if (folderIds.includes(id)) await removeFolder(id)
		},
		onSettled: () => refresh(client),
	})
}
