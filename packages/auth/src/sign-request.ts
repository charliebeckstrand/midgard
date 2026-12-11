const encoder = new TextEncoder()

/**
 * Returns the `x-app-signature` value of a request to the gateway.
 *
 * @internal
 * @remarks
 * The value is `t=<unix seconds>,v1=<hex>`. `v1` is the HMAC-SHA256, under
 * `key`, of five lines: `v1`, the method in capitals, the path with its query,
 * the browser address that the request sends in `x-client-ip` (empty when it
 * sends none), and `t`. The gateway accepts it for 60 seconds. asgard
 * `.claude/docs/midgard.md` holds the contract.
 */
export async function appSignature(
	key: string,
	request: { method: string; path: string; ip: string; time: number },
): Promise<string> {
	const lines = ['v1', request.method.toUpperCase(), request.path, request.ip, String(request.time)]

	const hmac = await crypto.subtle.importKey(
		'raw',
		encoder.encode(key),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign'],
	)

	const mac = new Uint8Array(
		await crypto.subtle.sign('HMAC', hmac, encoder.encode(lines.join('\n'))),
	)

	const hex = Array.from(mac, (byte) => byte.toString(16).padStart(2, '0')).join('')

	return `t=${request.time},v1=${hex}`
}

/**
 * Sets the address of the browser on a request to the gateway, and signs the request.
 *
 * @internal
 * @remarks
 * App Platform writes the address of the client into `do-connecting-ip` on each
 * hop, so a request from the app to the gateway holds the address of the app.
 * This function copies the address of the incoming request into `x-client-ip`.
 * Then it signs the request in `x-app-signature` (see {@link appSignature}).
 *
 * The gateway trusts `x-client-ip` only from a valid signature. In production,
 * it refuses a request with no signature, except its public reads.
 *
 * The query is signed as `URLSearchParams` writes it. The rewrite of Next writes
 * the query again, so `?q=a%20b` and `?q=a+b` must give one signature.
 *
 * The function always removes the values that the client sent in these headers.
 * Without a key, it sets neither header.
 *
 * @param headers - The headers of the request to the gateway.
 * @param incoming - The headers of the request from the browser.
 * @param request - The method, and the path with the query that the gateway serves, such as `/auth/session`. The path of `BIFROST_URL` is not part of it.
 * @param key - The key that the gateway shares, from `APP_SIGNING_KEY`.
 */
export async function signRequest(
	headers: Headers,
	incoming: Headers,
	request: { method: string; path: string },
	key: string | undefined,
) {
	headers.delete('x-client-ip')
	headers.delete('x-app-signature')

	if (!key) return

	const ip = incoming.get('do-connecting-ip') ?? ''

	if (ip) headers.set('x-client-ip', ip)

	// Any origin works as the base, because only the path and the query count.
	const { pathname, searchParams } = new URL(request.path, 'http://gateway')

	const query = searchParams.size ? `?${searchParams}` : ''

	// Not `Date.now()`: Next refuses it in the runtime stage of a prerender, which
	// a server read of the gateway reaches. Next keeps `performance` for a time
	// that is not output, and the signature never reaches the page.
	const time = Math.floor((performance.timeOrigin + performance.now()) / 1000)

	headers.set(
		'x-app-signature',
		await appSignature(key, { method: request.method, path: `${pathname}${query}`, ip, time }),
	)
}
