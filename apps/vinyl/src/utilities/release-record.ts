import type { Release, VinylRecord } from '../types'
import { splitNote } from './pressing-text'

/** A pressing of the catalog as a record of the collection, as Discogs gives it in a later read of the list. */
export function releaseRecord(
	release: Release,
	copy: Pick<VinylRecord, 'id' | 'folderId' | 'createdAt' | 'rating'>,
): VinylRecord {
	const { id, note: _note, tracks: _tracks, ...fields } = release

	return { ...fields, ...splitNote(release), releaseId: id, ...copy }
}
