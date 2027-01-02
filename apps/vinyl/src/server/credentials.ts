import { createHash, randomUUID } from 'node:crypto'
import { discogsApp } from 'shared/env'
import type { Credential, UserToken } from './account'

/**
 * The `authorization` header of OAuth 1.0a. Discogs takes the signature
 * `PLAINTEXT` over HTTPS, which is the two secrets, so nothing is hashed. Each
 * request needs a nonce of its own.
 */
export function oauthHeader(
	fields: Record<string, string>,
	{ token, secret = '' }: Partial<UserToken> = {},
): string {
	const app = discogsApp()

	const all = {
		oauth_consumer_key: app?.key ?? '',
		oauth_nonce: randomUUID(),
		oauth_signature: `${app?.secret ?? ''}&${secret}`,
		oauth_signature_method: 'PLAINTEXT',
		oauth_timestamp: String(Math.floor(Date.now() / 1000)),
		...(token && { oauth_token: token }),
		...fields,
	}

	return `OAuth ${Object.entries(all)
		.map(([name, value]) => `${name}="${encodeURIComponent(value)}"`)
		.join(', ')}`
}

/** The credential of a user. Its pool has a digest of the token, so that no log or error can show the token. */
export function userCredential(user: UserToken): Credential {
	const { token, secret } = user

	return {
		pool: `user:${createHash('sha256').update(token).digest('base64url')}`,
		authorize: () => (secret === undefined ? `Discogs token=${token}` : oauthHeader({}, user)),
	}
}

/** The credential of the app itself. It reads only what Discogs shows to everyone, so a private collection stays private. */
export const GUEST: Credential = {
	pool: 'guests',
	authorize: () => {
		const app = discogsApp()

		return app && `Discogs key=${app.key}, secret=${app.secret}`
	},
}
