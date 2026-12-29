import type { VinylFolder } from '../types'
import { readAnswer, sendChange } from './read-answer'

/** The calls of the browser to the folders. The route handlers of the app (`app/api/collection`) send them to Discogs. */

/** Each folder, by name. */
export function fetchFolders(signal?: AbortSignal): Promise<VinylFolder[]> {
	return readAnswer('/api/collection/folders', { signal })
}

/** Adds a folder with no record. */
export function createFolder(name: string): Promise<VinylFolder> {
	return sendChange('POST', 'folders', { name })
}

/** Gives a folder a new name. */
export function renameFolder({ id, name }: VinylFolder): Promise<void> {
	return sendChange('PUT', `folders/${id}`, { name })
}

/** Removes a folder that has no record. */
export function removeFolder(id: string): Promise<void> {
	return sendChange('DELETE', `folders/${id}`)
}
