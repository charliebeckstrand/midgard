/**
 * Sets the address of the browser on a request to the gateway.
 *
 * @internal
 * @remarks
 * App Platform writes the address of the client into `do-connecting-ip`, and it
 * writes it again on each hop. Thus a request from the app to the gateway holds
 * the address of the app. This function copies the address of the incoming
 * request into `x-client-ip`, with the secret in `x-client-ip-secret`, and the
 * gateway rate-limits by browser. It always removes the values that the client
 * sent in these headers. Without a secret or an address, it sets no address.
 *
 * @param headers - The headers of the request to the gateway.
 * @param incoming - The headers of the request from the browser.
 * @param secret - The secret that the gateway shares, from `CLIENT_IP_SECRET`.
 */
export function setClientIp(headers: Headers, incoming: Headers, secret: string | undefined) {
	headers.delete('x-client-ip')
	headers.delete('x-client-ip-secret')

	const ip = incoming.get('do-connecting-ip')

	if (secret && ip) {
		headers.set('x-client-ip', ip)
		headers.set('x-client-ip-secret', secret)
	}
}
