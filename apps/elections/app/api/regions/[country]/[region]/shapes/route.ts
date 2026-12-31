import { isCountryCode } from '@/countries'
import { findRegion } from '@/elections/regions'
import { subregionShapes } from '@/server/subregion-shapes'

type Context = { params: Promise<{ country: string; region: string }> }

/**
 * A day, in seconds. The atlas changes only with a release of the app. A
 * release that changes the form of the shapes must also change this path, or
 * a browser draws the shapes it holds from the release before.
 */
const DAY = 86_400

/**
 * The shapes of the subregions of one region, such as the counties of a state,
 * for the map of the Drawer. The atlas of all of them is too large for the
 * browser, so the browser asks for the shapes of one region here.
 */
export async function GET(request: Request, { params }: Context) {
	const { country, region: key } = await params

	const region = isCountryCode(country) ? findRegion(country, key) : undefined

	if (region === undefined) return Response.json({ message: 'Unknown region' }, { status: 404 })

	request.signal.throwIfAborted()

	return new Response(subregionShapes(region), {
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': `public, max-age=${DAY}`,
		},
	})
}
