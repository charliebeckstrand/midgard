import { isCountryCode } from '@/countries'
import type { CountryCode } from '@/countries/types'
import { cacheByKey } from '@/server/cache-by-key'
import { subregions } from '@/server/subregions'

type Context = { params: Promise<{ country: string }> }

/** A day, in seconds. The atlas changes only with a release of the app. */
const DAY = 86_400

/** Keep the JSON for each country so that a new search need not write the same outlines again. */
const searchJson = cacheByKey(String, (country: CountryCode) => JSON.stringify(subregions(country)))

/**
 * The subregions of a country with their outlines, such as each county of the
 * US, for the search. They are too large for a page, because Messages shows no
 * link preview for a page over 1 MB, so the browser asks for them here on the
 * first nonblank search query.
 */
export async function GET(request: Request, { params }: Context) {
	const { country } = await params

	if (!isCountryCode(country)) return Response.json({ message: 'Unknown country' }, { status: 404 })

	request.signal.throwIfAborted()

	return new Response(searchJson(country), {
		headers: {
			'Content-Type': 'application/json',
			'Cache-Control': `public, max-age=${DAY}`,
		},
	})
}
