import { getAlbum } from '@/server/catalog'
import { answerCatalogItem } from '@/server/catalog-route'

/** One album with its vinyl pressings, 100 at most. */
export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	return answerCatalogItem(params, getAlbum)
}
