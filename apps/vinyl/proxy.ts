import { forwardClientIp, proxy as gate } from 'auth/proxy'
import type { NextRequest } from 'next/server'

/** The page of a collection, and what it reads for a visitor: its records, their covers, and the tracks that the catalog has for them. */
const SHARED = /^\/(?:collection|covers|api\/vinyl\/collections|api\/catalog\/collections)\//

/** Lets anyone open the page of a collection, which finds out itself who can read it, and gates each other path by the session cookie. */
export function proxy(request: NextRequest) {
	return SHARED.test(request.nextUrl.pathname) ? forwardClientIp(request) : gate(request)
}

// The public images, such as the app icon, show on the signed-out pages too, and
// the image optimizer of Next requests them without the cookie of the reader.
// Thus the proxy does not run for a `.png` file, except on an auth or API path.
// The gateway answers each such path but the ones of the catalog, so the proxy
// always gates it and adds the address of the browser.
export const config = {
	matcher: [
		'/((?!_next/static|_next/image|favicon.ico|.*\\.png$).*)',
		'/auth/:path*',
		'/api/:path*',
	],
}
