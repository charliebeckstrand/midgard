import { unwrap } from 'shared/auth'
import { createMimirClient } from 'shared/mimir'
import type { FolderDraft, VinylFolder } from '../types'

/** The calls of the browser to the folders. The gateway sends them to Mimir, in asgard. */
const mimir = createMimirClient()

/** Each folder, in the order that the user gave them. */
export function fetchFolders(signal?: AbortSignal): Promise<VinylFolder[]> {
	return unwrap(mimir.GET('/api/vinyl/folders', { signal }))
}

/** Adds a folder after the others, and moves the records of the draft into it. */
export function createFolder(draft: FolderDraft): Promise<VinylFolder> {
	return unwrap(mimir.POST('/api/vinyl/folders', { body: draft }))
}

/** Gives a folder a new name. */
export function renameFolder({ id, name }: VinylFolder): Promise<VinylFolder> {
	return unwrap(mimir.PUT('/api/vinyl/folders/{id}', { params: { path: { id } }, body: { name } }))
}

/** Puts the folders in the order of `ids`, and gives them back in it. */
export function orderFolders(ids: string[]): Promise<VinylFolder[]> {
	return unwrap(mimir.PUT('/api/vinyl/folders/order', { body: { ids } }))
}

/** Removes a folder. Its records stay, in no folder. */
export async function removeFolder(id: string): Promise<void> {
	await unwrap(mimir.DELETE('/api/vinyl/folders/{id}', { params: { path: { id } } }))
}

/** Moves records to a folder, or out of any with `null`. */
export async function moveRecords(ids: string[], folderId: string | null): Promise<void> {
	await unwrap(mimir.POST('/api/vinyl/move', { body: { ids, folderId } }))
}
