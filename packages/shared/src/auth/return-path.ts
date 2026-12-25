/**
 * The query param of `/login` that holds the page to open after the sign-in.
 * The `proxy` of `auth` writes the same param.
 */
const NEXT = 'next'

/**
 * A path that the sign-in must not open: another site (`//host`), a path of the
 * gateway, or the sign-in itself. Next matches a rewrite in any case.
 */
const REFUSED_PATH = /^\/(?:\/|(?:auth|api|login)(?:\/|$))/i

/**
 * The address of the sign-in page that brings the user back to the current
 * page. On the sign-in page, that is the current address, which already names
 * the page.
 *
 * @internal
 */
export function signInPath(): string {
	const { pathname, search, hash } = window.location

	const page = `${pathname}${search}${hash}`

	if (pathname === '/login') return page

	return page === '/' ? '/login' : `/login?${new URLSearchParams({ [NEXT]: page })}`
}

/**
 * The page to open after the sign-in: the `?next=` of the address, else `/`.
 *
 * @internal
 * @remarks
 * Anyone can write a link to `/login`, so only a path to a page of this app passes. The
 * URL parser reads the value as the browser does, so a value such as
 * `/\example.com` gives its true origin.
 */
export function returnPath(): string {
	const { search, origin } = window.location

	const next = new URLSearchParams(search).get(NEXT)

	if (!next?.startsWith('/') || !URL.canParse(next, origin)) return '/'

	const url = new URL(next, origin)

	if (url.origin !== origin || REFUSED_PATH.test(url.pathname)) return '/'

	return `${url.pathname}${url.search}${url.hash}`
}

/**
 * Opens the sign-in page with the notice that too many wrong tries ended the
 * session (`QueryNotice`).
 *
 * @internal
 * @remarks A full page load, so that no state of the session stays.
 */
export function expireSession(): void {
	window.location.assign('/login?expired=true')
}
