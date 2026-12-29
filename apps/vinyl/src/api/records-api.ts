import type { RecordChange, RecordRef, VinylRecord } from '../types'
import { readAnswer, sendChange } from './read-answer'

/** The calls of the browser to the collection. The route handlers of the app (`app/api/collection`) send them to Discogs. */

/** Each record of the collection, the newest first. */
export function fetchRecords(signal?: AbortSignal): Promise<VinylRecord[]> {
	return readAnswer('/api/collection/records', { signal })
}

/** Adds a pressing to a folder, or to none, and gives the id of the new record. */
export async function createRecord(add: { releaseId: string; folderId?: string }): Promise<string> {
	const { id } = await sendChange<{ id: string }>('POST', 'records', add)

	return id
}

/** The part of a record that Discogs needs to find it. */
function toRef({ id, releaseId, folderId }: RecordRef): RecordRef {
	return { id, releaseId, folderId }
}

/** Writes the fields of `change`, and no other one. */
export function saveRecord(record: RecordRef, change: RecordChange): Promise<void> {
	return sendChange('POST', 'records/change', { record: toRef(record), change })
}

/** Moves records to a folder, or out of any with `null`. It takes `RECORDS_LIMIT` records at most. */
export function moveRecords(records: readonly RecordRef[], folderId: string | null): Promise<void> {
	return sendChange('POST', 'records/move', { records: records.map(toRef), folderId })
}

/** Removes records. It takes `RECORDS_LIMIT` records at most. */
export function removeRecords(records: readonly RecordRef[]): Promise<void> {
	return sendChange('POST', 'records/remove', { records: records.map(toRef) })
}
