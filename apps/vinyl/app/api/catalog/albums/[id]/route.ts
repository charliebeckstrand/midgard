import { getAlbum } from '@/server/catalog'
import { answerCatalogItem } from '@/server/catalog-route'

/** One album with each of its vinyl pressings. */
export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	return answerCatalogItem(params, getAlbum)
}
