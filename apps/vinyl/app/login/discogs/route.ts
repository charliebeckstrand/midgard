import type { NextRequest } from 'next/server'
import { isDevServer } from 'shared/env'
import { authorizeAddress, getRequestToken } from '@/server/discogs-oauth'
import { redirectTo } from '@/server/routes'
import { attempt } from '@/server/sign-in-attempt'
import { APP_ORIGIN } from '@/utilities/app-origin'
import { returnTarget } from '@/utilities/return-target'

/**
 * The origin that Discogs sends the user back to. In production it is fixed. The
 * client writes the `host` of a request, so with that one a person could start a
 * sign-in that brings the consent of somebody else to another site.
 */
function callbackOrigin({ headers, nextUrl }: NextRequest): string {
	return isDevServer() ? `http://${headers.get('host') ?? nextUrl.host}` : APP_ORIGIN
}

/** Starts a sign-in, and sends the user to Discogs. */
export async function GET(request: NextRequest) {
	const next = returnTarget(request.nextUrl.searchParams.get('next'))

	try {
		const token = await getRequestToken(`${callbackOrigin(request)}/login/discogs/callback`)

		await attempt.write({ ...token, next })

		return redirectTo(authorizeAddress(token))
	} catch (error) {
		console.error(error)

		return redirectTo('/login?error=failed')
	}
}
