/** An origin that no address of the app has, to resolve a path against. */
const ORIGIN = 'https://app.invalid'

/** Why the sign-in opens: Discogs did not sign the user in, it ended the access, or it shows no such collection to a guest. */
export type SignInError = 'failed' | 'expired' | 'hidden'

/** A path that is no page to return to: a route handler, or the sign-in itself. */
const REFUSED_PATH = /^\/(?:api|login)(?:\/|$)/i

/**
 * The page to open after the sign-in: `next`, or `/`. Anyone can write a link to
 * the sign-in, so only a path of the app passes. The URL parser reads the text as
 * the browser does, so a text such as `/\example.com` gives its true origin.
 */
export function returnTarget(next: unknown): string {
	if (typeof next !== 'string' || !next.startsWith('/') || !URL.canParse(next, ORIGIN)) return '/'

	const { origin, pathname, search, hash } = new URL(next, ORIGIN)

	// The path of `/.//example.com` starts with two slashes, and the browser reads those as another site.
	const leaves = origin !== ORIGIN || pathname.startsWith('//')

	return leaves || REFUSED_PATH.test(pathname) ? '/' : `${pathname}${search}${hash}`
}

/** The address of the sign-in that comes back to `next`, with the reason to show there. */
export function signInAddress(next: string, error?: SignInError): string {
	return `/login?${new URLSearchParams({ next, ...(error && { error }) })}`
}
