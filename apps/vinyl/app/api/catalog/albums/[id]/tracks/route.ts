import { getAlbumTracks } from '@/server/catalog'
import { answerCatalogItem } from '@/server/catalog-route'

/** The tracks of one album, as one of its releases lists them. */
export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	return answerCatalogItem(params, getAlbumTracks)
}
