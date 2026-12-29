import type { NextRequest } from 'next/server'
import { searchAlbums } from '@/server/discogs-catalog'
import { answerOwner } from '@/server/routes'

/** The albums that match `?q=`: a title, an artist, a catalog number, or a barcode. */
export function GET(request: NextRequest) {
	return answerOwner(() => searchAlbums(request.nextUrl.searchParams.get('q') ?? ''))
}
