import type { NextRequest } from 'next/server'
import { authorizeAddress, getRequestToken } from '@/server/discogs-oauth'
import { redirectTo } from '@/server/routes'
import { attempt } from '@/server/sign-in-attempt'
import { returnTarget } from '@/utilities/return-target'

/** The origin that the browser shows. Behind a proxy, the address of the request is that of the server. */
function publicOrigin({ headers, nextUrl }: NextRequest): string {
	const host = headers.get('x-forwarded-host') ?? headers.get('host') ?? nextUrl.host

	const protocol = headers.get('x-forwarded-proto')?.split(',')[0] ?? nextUrl.protocol.slice(0, -1)

	return `${protocol}://${host}`
}

/** Starts a sign-in, and sends the user to Discogs. */
export async function GET(request: NextRequest) {
	const next = returnTarget(request.nextUrl.searchParams.get('next'))

	try {
		const token = await getRequestToken(`${publicOrigin(request)}/login/discogs/callback`)

		await attempt.write({ ...token, next })

		return redirectTo(authorizeAddress(token))
	} catch (error) {
		console.error(error)

		return redirectTo('/login?error=failed')
	}
}
