import { redirectTo } from '@/server/routes'
import { endSession, isRevoked, readAccount } from '@/server/session'

/**
 * Ends a session whose token Discogs refuses. A page cannot change a cookie
 * while it renders, so it sends the user here. Any site can link to this path, so
 * it first asks Discogs about the token.
 */
export async function GET() {
	const account = await readAccount()

	if (!account) return redirectTo('/login')

	// A redirect to the page could come back here without an end.
	if (!(await isRevoked(account))) {
		return new Response('<p>Something went wrong. <a href="/">Try again</a></p>', {
			status: 503,
			headers: { 'content-type': 'text/html; charset=utf-8' },
		})
	}

	await endSession()

	return redirectTo('/login?error=expired')
}
