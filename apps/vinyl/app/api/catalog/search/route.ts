import type { NextRequest } from 'next/server'
import { searchAlbums } from '@/server/discogs-catalog'
import { answerOwner } from '@/server/routes'

/** The albums that match `?q=`: a title, an artist, a catalog number, or a barcode. */
export function GET(request: NextRequest) {
	return answerOwner(async () => {
		try {
			return await searchAlbums(request.nextUrl.searchParams.get('q') ?? '', request.signal)
		} catch (error) {
			// A reader who left needs no answer. A timeout still reports a busy catalog.
			if (request.signal.aborted) return undefined

			throw error
		}
	})
}
