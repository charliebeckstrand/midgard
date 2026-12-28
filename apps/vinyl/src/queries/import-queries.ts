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

/** The most characters of the name of a folder. */
const MAX_FOLDER_NAME = 100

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

/** The id of the folder of each name, by its key. It makes each folder that the user does not have. */
async function makeFolders(names: readonly string[], folders: readonly VinylFolder[]) {
	const ids = new Map(folders.map(({ id, name }) => [folderKey(name), id]))

	const made: string[] = []

	for (const name of names) {
		if (ids.has(folderKey(name))) continue

		const { id } = await createFolder({ name: name.slice(0, MAX_FOLDER_NAME) })

		ids.set(folderKey(name), id)

		made.push(id)
	}

	return { ids, made }
}

/**
 * Adds the records that the collection does not have, each one in its folder.
 * An import that failed can have added some of them, so this reads the
 * collection first, and a second try adds only the others.
 */
async function sendImport(entries: readonly ImportEntry[]): Promise<ImportResult> {
	const [held, folders] = await Promise.all([fetchRecords(), fetchFolders()])

	const left = leaveOutHeld(entries, held)

	const { ids, made } = await makeFolders(
		left.flatMap(({ record }) => record.folder ?? []),
		folders,
	)

	const drafts = left.map((entry) => ({
		...importDraft(entry),
		folderId: ids.get(folderKey(entry.record.folder ?? '')),
	}))

	const recordIds: string[] = []

	for (const part of splitImport(drafts)) recordIds.push(...(await importRecords(part)))

	return { recordIds, folderIds: made }
}

/** Adds the records of a file to the collection. */
export function useImportRecords() {
	const client = useQueryClient()

	return useMutation({ mutationFn: sendImport, onSettled: () => refresh(client) })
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
