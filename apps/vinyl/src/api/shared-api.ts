import type { Track, VinylFolder, VinylRecord } from '../types'
import { readAnswer } from './read-answer'

/** The calls of the browser to a collection that its owner shares. They need no session, and only read. */

function readShared<T>(id: string, part: string, signal?: AbortSignal): Promise<T> {
	return readAnswer(`/api/collections/${id}/${part}`, { signal })
}

/** Each record of a shared collection, the newest first. */
export function fetchSharedRecords(id: string, signal?: AbortSignal): Promise<VinylRecord[]> {
	return readShared(id, 'records', signal)
}

/** Each folder of a shared collection, by name. */
export function fetchSharedFolders(id: string, signal?: AbortSignal): Promise<VinylFolder[]> {
	return readShared(id, 'folders', signal)
}

/** The tracks of one record of a shared collection. */
export function fetchSharedTracks(
	id: string,
	recordId: string,
	signal?: AbortSignal,
): Promise<Track[]> {
	return readShared(id, `tracks/${recordId}`, signal)
}

/** As {@link fetchSharedTracks}, before the reader asks. It gives nothing while Discogs has no room for it. */
export function fetchSharedTracksAhead(
	id: string,
	recordId: string,
	signal?: AbortSignal,
): Promise<Track[] | undefined> {
	return readShared(id, `tracks/${recordId}?ahead`, signal)
}
