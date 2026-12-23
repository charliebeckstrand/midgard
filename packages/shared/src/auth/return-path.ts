/**
 * The query param of `/login` that holds the page to open after the sign-in.
 * The `proxy` of `auth` writes the same param.
 */
const NEXT = 'next'

/** A path that the sign-in must not open: another site (`//host`), or a path of the gateway. */
const REFUSED_PATH = /^\/(?:\/|(?:auth|api)(?:\/|$))/

/**
 * The address of the sign-in page that brings the user back to the current
 * page.
 *
 * @internal
 */
export function signInPath(): string {
	const { pathname, search, hash } = window.location

	const page = `${pathname}${search}${hash}`

	return page === '/' ? '/login' : `/login?${new URLSearchParams({ [NEXT]: page })}`
}

/**
 * The page to open after the sign-in: the `?next=` of the address, else `/`.
 *
 * @internal
 * @remarks
 * Anyone can write a link to `/login`, so only a page of this app passes. The
 * URL parser reads the value as the browser does, so a value such as
 * `/\example.com` gives its true origin.
 */
export function returnPath(): string {
	const { search, origin } = window.location

	const next = new URLSearchParams(search).get(NEXT)

	if (next === null || !URL.canParse(next, origin)) return '/'

	const url = new URL(next, origin)

	if (url.origin !== origin || REFUSED_PATH.test(url.pathname)) return '/'

	return `${url.pathname}${url.search}${url.hash}`
}
