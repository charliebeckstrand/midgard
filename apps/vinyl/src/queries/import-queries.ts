'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { createFolder, fetchFolders, removeFolder } from '../api/folders-api'
import { fetchRecords, importRecords, removeRecords } from '../api/records-api'
import { takeSnapshot } from '../api/snapshots-api'
import type { VinylFolder } from '../types'
import type { ImportEntry } from '../utilities/import-records'
import { importDraft, leaveOutHeld, splitImport } from '../utilities/import-records'
import { COLLECTION_SCOPE, refreshCollection } from './snapshots-queries'

/** What an import added: the ids of its records, and those of the folders that it made. */
export type ImportResult = {
	recordIds: string[]
	folderIds: string[]
	/** Whether the import took a snapshot first, which is another way back. */
	hasSnapshot?: boolean
}

function folderKey(name: string): string {
	return name.trim().toLowerCase()
}

/** What one try of an import takes. */
type ImportTry = {
	/** Each vinyl record of the file. */
	entries: readonly ImportEntry[]
	/** What this try added, which is nothing at the start. The try writes the ids of each answer here at once, so a later failure does not lose them. */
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
 * them. Then it takes a snapshot, which the user can restore, and an import whose
 * snapshot fails adds nothing. A collection with no record has nothing to restore,
 * so it takes none.
 */
async function sendImport({ entries, added }: ImportTry) {
	const [held, folders] = await Promise.all([fetchRecords(), fetchFolders()])

	const left = leaveOutHeld(entries, held)

	if (left.length === 0) return

	if (held.length > 0) {
		await takeSnapshot()

		added.hasSnapshot = true
	}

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
}

/**
 * Adds the records of a file to the collection. `onAdded` fires when the page has
 * them, also after the component is gone. A large file takes more than one
 * request, so an import that fails can have added a part, and it fires for that
 * part too.
 */
export function useImportRecords(onAdded: (result: ImportResult) => void) {
	const client = useQueryClient()

	return useMutation({
		mutationFn: sendImport,
		// The next import waits, so that it knows what the last one added.
		scope: COLLECTION_SCOPE,
		onSettled: async (_result, _error, { added }) => {
			await refreshCollection(client)

			if (added.recordIds.length + added.folderIds.length > 0) onAdded(added)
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
		// The next import waits, so that it does not leave out a record that this removes.
		scope: COLLECTION_SCOPE,
		onSettled: () => refreshCollection(client),
	})
}
