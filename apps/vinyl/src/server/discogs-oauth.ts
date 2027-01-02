import type { UserToken } from './account'
import { oauthHeader } from './credentials'
import { DISCOGS, DiscogsError, TIMEOUT_MS, USER_AGENT } from './discogs-client'

/** Asks for a token. Discogs answers with the fields of a form, and not with JSON. */
async function askToken(
	method: 'GET' | 'POST',
	path: string,
	authorization: string,
): Promise<Required<UserToken>> {
	const response = await fetch(`${DISCOGS}/oauth/${path}`, {
		method,
		headers: {
			authorization,
			'content-type': 'application/x-www-form-urlencoded',
			'user-agent': USER_AGENT,
		},
		signal: AbortSignal.timeout(TIMEOUT_MS),
	})

	if (!response.ok) throw new DiscogsError(response.status)

	const fields = new URLSearchParams(await response.text())

	const token = fields.get('oauth_token')

	const secret = fields.get('oauth_token_secret')

	if (!token || !secret) throw new Error('Discogs gave no token.')

	return { token, secret }
}

/** A token to ask the user with. Discogs sends the user back to `callback`. */
export function getRequestToken(callback: string): Promise<Required<UserToken>> {
	return askToken('GET', 'request_token', oauthHeader({ oauth_callback: callback }))
}

/** The page of Discogs that asks the user to let the app in. */
export function authorizeAddress({ token }: UserToken): string {
	return `https://www.discogs.com/oauth/authorize?${new URLSearchParams({ oauth_token: token })}`
}

/** The token of the user, for the request token that the user agreed to. */
export function getAccessToken(request: UserToken, verifier: string): Promise<Required<UserToken>> {
	return askToken('POST', 'access_token', oauthHeader({ oauth_verifier: verifier }, request))
}
