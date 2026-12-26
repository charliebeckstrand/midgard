import type { Place } from '../types'

/**
 * The address that opens the directions to a place, from where the reader is,
 * in Google Maps. A phone with the app opens the app, and each other device
 * opens the web page.
 *
 * It names the place by its coordinates, not by its address line, because the
 * coordinates are the exact position, and an address can match more than one
 * place.
 */
export function directionsHref({ latitude, longitude }: Place): string {
	return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`
}

/**
 * The address that a link to a website opens. The form takes each http(s)
 * address that `URL` reads, also one with one slash after the scheme, such as
 * `https:/katz.com`. The browser reads such a link as a path of the app, so the
 * link takes the address that `URL` writes.
 */
export function websiteHref(url: string): string {
	return new URL(url).href
}

/**
 * The host of a website, with no `www.`, such as `pasteisdebelem.pt`. It reads
 * the address as text, because `URL` writes a host with accents in Punycode.
 * The form also takes an address with one slash or none after the scheme.
 */
export function websiteHost(url: string): string {
	return url.replace(/^https?:\/*(?:www\.)?/i, '').replace(/[/?#].*$/, '')
}
