import { forwardClientIp, proxy as gate } from 'auth/proxy'
import type { NextRequest } from 'next/server'

/** The page of a collection, and what it reads for a visitor: its records, its folders, and the tracks of a record. */
const SHARED = /^\/(?:collection|api\/collections)\//

/** Lets anyone open the page of a collection, which finds out itself whether the reader is its owner, and gates each other path by the session cookie. */
export function proxy(request: NextRequest) {
	return SHARED.test(request.nextUrl.pathname) ? forwardClientIp(request) : gate(request)
}

// The public images, such as the app icon, show on the signed-out pages too, and
// the image optimizer of Next requests them without the cookie of the reader.
// Thus the proxy does not run for a `.png` file, except on an auth or API path.
// The proxy always gates these two, because the gateway answers the first, and a
// route handler of the app can answer the second with any end.
export const config = {
	matcher: [
		'/((?!_next/static|_next/image|favicon.ico|.*\\.png$).*)',
		'/auth/:path*',
		'/api/:path*',
	],
}
