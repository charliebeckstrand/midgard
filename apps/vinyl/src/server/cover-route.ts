import type { CatalogCover } from '../types'
import { THUMBNAIL_SIZES } from '../utilities/cover-url'
import { isId } from '../utilities/is-id'
import { requestThumbnail } from './cover-archive'

const DAY = 24 * 60 * 60

/** The header that lets the browser, and each cache before it, keep an answer for `days`. */
const keepFor = (days: number) => ({ 'cache-control': `public, max-age=${days * DAY}` })

/**
 * How long a browser keeps a cover. A cover seldom changes. The archive has no
 * such time on its redirects, so each visit would wait for them again.
 */
const FOUND = keepFor(30)

/** How long a browser keeps the news that a cover is missing. A person can add one to the archive. */
const MISSING = keepFor(1)

const KINDS: readonly string[] = ['release', 'release-group'] satisfies CatalogCover['kind'][]

/** The answer for a cover that did not come. The browser asks for it again on the next visit. */
function refuse(status: number): Response {
	return new Response(null, { status, headers: { 'cache-control': 'no-store' } })
}

/**
 * The answer with a small copy of a cover. It passes the picture on as it comes,
 * and the server keeps no copy. The path names only a cover of the archive, so
 * the route is no open proxy.
 */
export async function answerCover(
	params: Promise<{ kind: string; id: string; size: string }>,
): Promise<Response> {
	const { kind, id, size } = await params

	const width = THUMBNAIL_SIZES.find((one) => String(one) === size)

	if (!KINDS.includes(kind) || !isId(id) || width === undefined) return refuse(404)

	try {
		const picture = await requestThumbnail({ kind: kind as CatalogCover['kind'], id }, width)

		if (picture.status === 404) return new Response(null, { status: 404, headers: MISSING })

		const type = picture.headers.get('content-type') ?? ''

		if (!picture.ok || !type.startsWith('image/')) return refuse(502)

		return new Response(picture.body, { headers: { ...FOUND, 'content-type': type } })
	} catch (error) {
		console.error(error)

		return refuse(502)
	}
}
