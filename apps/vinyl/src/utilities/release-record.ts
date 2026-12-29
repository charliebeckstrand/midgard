import type { Release, VinylRecord } from '../types'
import { splitNote } from './pressing-text'

/** A pressing of the catalog as a record of the collection, as Discogs gives it in a later read of the list. */
export function releaseRecord(
	release: Release,
	copy: Pick<VinylRecord, 'id' | 'folderId' | 'createdAt' | 'rating'>,
): VinylRecord {
	// The list has no country, and only the year of the release.
	const { id, note: _note, tracks: _tracks, country: _country, releasedOn, ...fields } = release

	return {
		...fields,
		...splitNote(release),
		releaseId: id,
		releasedOn: releasedOn?.slice(0, 4),
		...copy,
	}
}
