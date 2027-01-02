import type { NextRequest } from 'next/server'
import { redirectTo } from '@/server/routes'
import { readAccount } from '@/server/session'

/**
 * The home of the app has no content. It sends the signed-in user to the
 * collection with the query of the address, and a guest to the sign-in.
 *
 * It is a route handler and not a page, because Next answers a redirect of a
 * page with `200`, and the browser then goes on only after it loads the scripts.
 */
export async function GET(request: NextRequest): Promise<Response> {
	const account = await readAccount()

	// With no return address: that of a link in the app has the `_rsc` param of Next, which must not show later.
	return redirectTo(account ? `/collection/${account.username}${request.nextUrl.search}` : '/login')
}
