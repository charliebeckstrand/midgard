import { GatewayError, requireSession } from 'auth'
import { redirect } from 'next/navigation'
import type { NextRequest } from 'next/server'
import { readSharing } from '@/server/collection'

/**
 * The home of the app has no content. It sends the signed-in user to their
 * collection with the query of the address, and a guest to the sign-in.
 *
 * It is a route handler and not a page, because Next answers a redirect of a
 * page with `200`, and the browser then goes on only after it loads the scripts.
 */
export async function GET(request: NextRequest): Promise<Response> {
	const sharing = readSharing()

	// The redirect of an ended session leaves the read with no reader, and Node
	// reports a refused promise that nothing reads.
	sharing.catch(() => {})

	try {
		// With no return address: that of a link in the app has the `_rsc` param of Next, which must not show later.
		await requireSession()

		const { id } = await sharing

		redirect(`/collection/${id}${request.nextUrl.search}`)
	} catch (error) {
		if (!(error instanceof GatewayError)) throw error

		console.error(error)

		return new Response('Something went wrong. Try again soon.', { status: 503 })
	}
}
