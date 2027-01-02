import type { UserToken } from './account'
import { sealedCookie } from './sealed-cookie'

/** How long the user has on Discogs, in milliseconds. Its request token lasts as long. */
const ATTEMPT_SPAN = 15 * 60 * 1000

/** A sign-in that waits for the user to come back from Discogs: its request token, and the page to open after it. */
export const attempt = sealedCookie<Required<UserToken> & { next: string }>('attempt', ATTEMPT_SPAN)
