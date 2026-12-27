import type { RecordDraft, Release } from '../types'
import { splitNote } from './pressing-text'

/** A pressing of the catalog as a new record of the collection, with nothing about the copy yet. */
export function releaseDraft(release: Release): RecordDraft {
	const { id, albumId, note: _note, ...fields } = release

	return {
		...fields,
		...splitNote(release),
		releaseId: id,
		releaseGroupId: albumId,
		rating: 0,
		photos: [],
	}
}
