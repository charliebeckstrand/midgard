import { unwrap } from 'shared/auth'
import { createMimirClient } from 'shared/mimir'
import type { VinylSnapshot } from '../types'

/** The calls of the browser to the snapshots. The gateway sends them to Mimir, in asgard. */
const mimir = createMimirClient()

/** Each snapshot of the collection, the newest first. Mimir keeps the last five. */
export function fetchSnapshots(signal?: AbortSignal): Promise<VinylSnapshot[]> {
	return unwrap(mimir.GET('/api/vinyl/snapshots', { signal }))
}

/** Saves the records and the folders as they are. */
export function takeSnapshot(): Promise<VinylSnapshot> {
	return unwrap(mimir.POST('/api/vinyl/snapshots'))
}

/** Puts the records and the folders of a snapshot in the place of the present ones, and gives back a snapshot of those. */
export function restoreSnapshot(id: string): Promise<VinylSnapshot> {
	return unwrap(mimir.POST('/api/vinyl/snapshots/{id}/restore', { params: { path: { id } } }))
}

/** Removes a snapshot for good. The collection stays as it is. */
export async function removeSnapshot(id: string): Promise<void> {
	await unwrap(mimir.DELETE('/api/vinyl/snapshots/{id}', { params: { path: { id } } }))
}
