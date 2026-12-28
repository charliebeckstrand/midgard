import { unwrap } from 'shared/auth'
import { createMimirClient } from 'shared/mimir'
import type { SavedTracks, VinylFolder, VinylRecord } from '../types'
import { readSharedRecord } from '../utilities/shared-record'

/** The calls of the browser to a collection that its owner shares. They need no session, and only read. */
const mimir = createMimirClient()

/** Each record of a shared collection, the newest first. */
export async function fetchSharedRecords(id: string, signal?: AbortSignal): Promise<VinylRecord[]> {
	const records = await unwrap(
		mimir.GET('/api/vinyl/collections/{id}/records', { params: { path: { id } }, signal }),
	)

	return records.map(readSharedRecord)
}

/** The tracks of each record of a shared collection that has any. */
export function fetchSharedTracks(id: string, signal?: AbortSignal): Promise<SavedTracks[]> {
	return unwrap(
		mimir.GET('/api/vinyl/collections/{id}/tracks', { params: { path: { id } }, signal }),
	)
}

/** Each folder of a shared collection, in the order of its owner. */
export function fetchSharedFolders(id: string, signal?: AbortSignal): Promise<VinylFolder[]> {
	return unwrap(
		mimir.GET('/api/vinyl/collections/{id}/folders', { params: { path: { id } }, signal }),
	)
}
