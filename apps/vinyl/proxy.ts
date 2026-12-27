export { proxy } from 'auth/proxy'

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
