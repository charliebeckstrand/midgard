import { cache } from 'react'
import type { Account, UserToken } from './account'
import { userCredential } from './credentials'
import { DiscogsError } from './discogs-client'
import { readUsername } from './discogs-collection'
import { sealedCookie } from './sealed-cookie'

/** How long a sign-in lasts, in milliseconds. */
const SESSION_SPAN = 90 * 24 * 60 * 60 * 1000

/** The session is the token of the user and the name of its account. The server stores neither. */
const session = sealedCookie<UserToken & { username: string }>('session', SESSION_SPAN)

/** The account of the signed-in user, or `undefined` for a guest. */
export const readAccount = cache(async (): Promise<Account | undefined> => {
	const user = await session.read()

	return user && { ...userCredential(`user:${user.username}`, user), username: user.username }
})

/** Signs in the user of `user`, or throws the refusal of Discogs. */
export async function startSession(user: UserToken): Promise<void> {
	// Discogs tells whose token it is, so these requests have no pool of a user yet.
	const username = await readUsername(userCredential('sign-in', user))

	await session.write({ ...user, username })
}

/** Signs the user out of the app. Only the user can take the token back, on Discogs. */
export const endSession = session.clear

/** Whether Discogs refused the credential of a request. */
export function isUnauthorized(error: unknown): boolean {
	return error instanceof DiscogsError && error.status === 401
}

/**
 * Whether Discogs takes the token of `account` no more, such as after the user
 * took it back. Readers share a read of the catalog, so a `401` can be about the
 * token of another one.
 */
export async function isRevoked(account: Account): Promise<boolean> {
	return readUsername(account).then(() => false, isUnauthorized)
}
