import type { RecordDraft } from '../types'

/** The fields that each new record needs, with nothing in them. Spread them first, so that what is known replaces them. */
export function emptyRecord(): Pick<RecordDraft, 'genres' | 'tracks' | 'photos' | 'rating'> {
	return { genres: [], tracks: [], photos: [], rating: 0 }
}
