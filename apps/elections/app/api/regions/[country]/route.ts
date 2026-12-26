import { hasRegions } from '@/elections/regions'
import { subregions } from '@/server/subregions'

type Context = { params: Promise<{ country: string }> }

/** A day, in seconds. The atlas changes only with a release of the app. */
const DAY = 86_400

/**
 * The subregions of a country with their outlines, such as each county of the
 * US, for the search. They are too large for a page, because Messages shows no
 * link preview for a page over 1 MB, so the browser asks for them here when the
 * search opens.
 */
export async function GET(_request: Request, { params }: Context) {
	const { country } = await params

	if (!hasRegions(country)) return Response.json({ message: 'Unknown country' }, { status: 404 })

	return Response.json(subregions(country), {
		headers: { 'Cache-Control': `public, max-age=${DAY}` },
	})
}
