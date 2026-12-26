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

/** An address with `https://` in front when it has no http(s) scheme, such as `katzs.com`. */
export function withScheme(address: string): string {
	return /^https?:/i.test(address) ? address : `https://${address}`
}

/**
 * The address that a link to a website opens. The record holds the address as
 * the reader typed it, which can have no scheme, such as `katzs.com`, or one
 * slash after the scheme, such as `https:/katzs.com`. The browser reads such a
 * link as a path of the app, so the link takes the address that `URL` writes.
 */
export function websiteHref(url: string): string {
	return new URL(withScheme(url)).href
}

/**
 * The host of a website, with no `www.`, such as `pasteisdebelem.pt`. It reads
 * the address as text, because `URL` writes a host with accents in Punycode.
 * The form also takes an address with no scheme, and one with one slash or none
 * after the scheme.
 */
export function websiteHost(url: string): string {
	return url.replace(/^(?:https?:)?\/*(?:www\.)?/i, '').replace(/[/?#].*$/, '')
}
