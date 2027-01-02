import type { NextRequest } from 'next/server'
import { getAccessToken } from '@/server/discogs-oauth'
import { redirectTo } from '@/server/routes'
import { startSession } from '@/server/session'
import { attempt } from '@/server/sign-in-attempt'

/**
 * Ends a sign-in, when the user comes back from Discogs. The token must be that
 * of the attempt of this browser, so a link to this path cannot sign a person in
 * to the account of another one.
 */
export async function GET({ nextUrl: { searchParams } }: NextRequest) {
	const started = await attempt.read()

	await attempt.clear()

	// The user declined, so no message tells it again.
	if (searchParams.has('denied')) return redirectTo('/login')

	const verifier = searchParams.get('oauth_verifier')

	if (!started || !verifier || searchParams.get('oauth_token') !== started.token) {
		return redirectTo('/login?error=failed')
	}

	try {
		await startSession(await getAccessToken(started, verifier))

		return redirectTo(started.next)
	} catch (error) {
		console.error(error)

		return redirectTo('/login?error=failed')
	}
}
