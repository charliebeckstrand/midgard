// Pages that open without a session. The pages that an email links to also open
// with one, so they are not in the guest layout of an app.
const guestRoutes = ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email']

// Matches on a path boundary, so `/login-help` is not within `/login`.
function isWithin(pathname: string, route: string): boolean {
	return pathname === route || pathname.startsWith(`${route}/`)
}

/**
 * True when `pathname` is a guest route, such as `/login`, or a subpath of one.
 *
 * @internal
 */
export function isGuestRoute(pathname: string): boolean {
	return guestRoutes.some((route) => isWithin(pathname, route))
}

/**
 * True when `pathname` is the same-origin auth route (`/auth`) or a subpath of it.
 *
 * @internal
 */
export function isAuthRoute(pathname: string): boolean {
	return isWithin(pathname, '/auth')
}

/**
 * True when `pathname` is the same-origin API route (`/api`) or a subpath of it.
 *
 * @internal
 */
export function isApiRoute(pathname: string): boolean {
	return isWithin(pathname, '/api')
}
