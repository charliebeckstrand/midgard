import { redirectTo } from '@/server/routes'
import { endSession } from '@/server/session'

/**
 * Ends a session whose token Discogs refuses. A page cannot change a cookie
 * while it renders, so it sends the user here.
 */
export async function GET() {
	await endSession()

	return redirectTo('/login?error=expired')
}
