import type { FullRecord, RecordDraft } from '../types'

/**
 * A stored record as the draft that writes it back unchanged. A save keeps the
 * folder of a record, so the draft does not name it. A draft names a photo by its key.
 */
export function recordDraft({
	id: _id,
	createdAt: _createdAt,
	folderId: _folderId,
	cover,
	photos,
	...fields
}: FullRecord): RecordDraft {
	return {
		...fields,
		cover: cover?.kind === 'photo' ? { kind: 'photo', key: cover.key } : cover,
		photos: photos.map(({ key }) => key),
	}
}
