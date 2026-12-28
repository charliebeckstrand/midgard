import type { SharedRecord } from '../types'

/**
 * A record of a shared collection in the form of a record of the user, so one
 * page shows both. Mimir does not tell what the owner keeps private, such as the
 * price, the notes, and the photos.
 */
export function readSharedRecord<Shown extends SharedRecord>(record: Shown) {
	return { ...record, photos: [] }
}
