import { unwrap } from 'shared/auth'
import { createMimirClient } from 'shared/mimir'
import type {
	FullRecord,
	ImportedRecord,
	RecordDraft,
	SavedTracks,
	Track,
	VinylRecord,
} from '../types'

/** The calls of the browser to the collection. The gateway sends them to Mimir, in asgard. */
const mimir = createMimirClient()

/** Each record of the collection, the newest first. */
export function fetchRecords(signal?: AbortSignal): Promise<VinylRecord[]> {
	return unwrap(mimir.GET('/api/vinyl', { signal }))
}

/** One record with its tracks. */
export function fetchRecord(id: string, signal?: AbortSignal): Promise<FullRecord> {
	return unwrap(mimir.GET('/api/vinyl/{id}', { params: { path: { id } }, signal }))
}

/** The tracks of each record that has any. */
export function fetchTracks(signal?: AbortSignal): Promise<SavedTracks[]> {
	return unwrap(mimir.GET('/api/vinyl/tracks', { signal }))
}

/** Replaces the tracks of a record, and no other field. */
export async function saveTracks(id: string, tracks: Track[]): Promise<void> {
	await unwrap(mimir.PUT('/api/vinyl/{id}/tracks', { params: { path: { id } }, body: { tracks } }))
}

/** Adds one record and gives back the stored one. */
export function createRecord(draft: RecordDraft): Promise<FullRecord> {
	return unwrap(mimir.POST('/api/vinyl', { body: draft }))
}

/** Adds many records in one change, and gives back their ids in the same order. */
export async function importRecords(records: ImportedRecord[]): Promise<string[]> {
	const { ids } = await unwrap(mimir.POST('/api/vinyl/import', { body: { records } }))

	return ids
}

/** Replaces each field of a record but its folder, and gives back the stored record. */
export function saveRecord(id: string, draft: RecordDraft): Promise<FullRecord> {
	return unwrap(mimir.PUT('/api/vinyl/{id}', { params: { path: { id } }, body: draft }))
}

/** Removes records. */
export async function removeRecords(ids: string[]): Promise<void> {
	await unwrap(mimir.POST('/api/vinyl/remove', { body: { ids } }))
}
