import { CATEGORY_VALUES } from '../constants'
import type { PlaceCategory } from '../types'
import { websiteHref, withScheme } from '../utilities/places-links'

/**
 * The field readers that the client edges use. Mimir, in asgard, validates each
 * place that the app sends. The address codec must not trust a link, and the
 * form must refuse what Mimir refuses, so these readers apply the same rules.
 */

/** One of the categories a place can carry. */
export function isCategory(value: unknown): value is PlaceCategory {
	return CATEGORY_VALUES.includes(value as PlaceCategory)
}

/**
 * A `YYYY-MM-DD` day, which is the granularity a visit is recorded at.
 *
 * The shape and the date both: `2026-13-45` is a well-formed field and not a
 * day, and a reader can type one into the address bar.
 */
export function isDay(value: unknown): value is string {
	if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false

	// `Date.parse` rolls `2026-02-31` over to March 3, so compare the day it reads back.
	const date = new Date(`${value}T00:00:00Z`)

	return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}

/** The end of a host with a top-level domain, such as `.com`. A host such as `localhost`, an IP address, or `example.` has none. */
const TOP_LEVEL_DOMAIN = /\.(?:[a-z]{2,}|xn--[a-z0-9-]+)$/i

/**
 * Whether a string is an http(s) address, or an address with no scheme, such as
 * `katzs.com/menu`. The form uses it, so that it refuses the same addresses that
 * Mimir refuses.
 *
 * An address with no scheme must have a host with a top-level domain, so that a
 * word and a different scheme are not addresses. It must have no user name, so
 * that an email address is not one.
 */
export function isWebAddress(value: string): boolean {
	const address = withScheme(value)

	if (!URL.canParse(address)) return false

	const { username, hostname } = new URL(address)

	return address === value || (username === '' && TOP_LEVEL_DOMAIN.test(hostname))
}

/**
 * Whether a string is a web address that can open: one with a host that ends in
 * a top-level domain. The form does not offer to open a different address.
 */
export function isWebsite(value: string): boolean {
	return isWebAddress(value) && TOP_LEVEL_DOMAIN.test(new URL(websiteHref(value)).hostname)
}
