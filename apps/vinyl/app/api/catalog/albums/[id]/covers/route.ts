import { getCoveredPressings } from '@/server/catalog'
import { answerCatalogItem } from '@/server/catalog-route'

/** The vinyl pressings of one album that have a cover of their own. */
export function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	return answerCatalogItem(params, getCoveredPressings)
}
