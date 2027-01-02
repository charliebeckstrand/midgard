import { requireSession } from 'auth'
import { redirect, unstable_rethrow } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { readServerAccount } from '@/server/discogs-collection'

/**
 * The home of the app has no content. It sends the signed-in user to the
 * collection with the query of the address, and a guest to the sign-in.
 *
 * It is a route handler and not a page, because Next answers a redirect of a
 * page with `200`, and the browser then goes on only after it loads the scripts.
 */
export async function GET(request: NextRequest): Promise<Response> {
	try {
		// With no return address: that of a link in the app has the `_rsc` param of Next, which must not show later.
		await requireSession()

		const { username } = await readServerAccount()

		redirect(`/collection/${username}${request.nextUrl.search}`)
	} catch (error) {
		// A redirect is an error of Next.
		unstable_rethrow(error)

		console.error(error)

		return new Response('Something went wrong. Try again soon.', { status: 503 })
	}
}
