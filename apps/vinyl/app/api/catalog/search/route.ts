import type { NextRequest } from 'next/server'
import { searchAlbums } from '@/server/catalog'
import { answerCatalog } from '@/server/catalog-route'

/** The albums that match `?q=`: a title, an artist, a catalog number, or a barcode. */
export function GET(request: NextRequest) {
	return answerCatalog(() => searchAlbums(request.nextUrl.searchParams.get('q') ?? ''))
}
