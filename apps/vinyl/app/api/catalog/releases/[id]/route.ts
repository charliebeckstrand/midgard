import { getRelease } from '@/server/catalog'
import { answerCatalogItem } from '@/server/catalog-route'

/** One pressing with its tracks, its genres, and its cover. */
export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	return answerCatalogItem(params, getRelease)
}
