'use client'

import { useSearchParams } from 'next/navigation'
import type { FilterKey, RecordFilter } from '../utilities/record-filter'
import { FILTER_KEYS, readFilter } from '../utilities/record-filter'

/** The params of the address: the open record, the artist whose records the page shows, and the filter. */
type AddressParam = 'record' | 'artist' | FilterKey

/** A change of the address. `null` removes a param, and a list writes the param once for each value. */
type AddressChange = Partial<Record<AddressParam, string | readonly string[] | null>>

/** The change that removes each filter. */
const NO_FILTER: AddressChange = Object.fromEntries(FILTER_KEYS.map((key) => [key, null]))

/** The address of the page after `change`. It keeps each other param. */
function toHref(params: URLSearchParams, change: AddressChange) {
	const next = new URLSearchParams(params)

	for (const [param, value] of Object.entries(change)) {
		next.delete(param)

		for (const one of [value ?? []].flat()) next.append(param, one)
	}

	// One order of the params, so that the order of the changes does not show in the address.
	next.sort()

	return next.size === 0 ? '/' : `/?${next}`
}

/**
 * Writes the address with the History API and not with the router, because the
 * page reads the collection on the server, and a step of the router reads it
 * again. Next gives the new address to `useSearchParams`. A change that keeps
 * the address is no step in the history.
 */
function walk(change: AddressChange) {
	const params = new URLSearchParams(window.location.search)

	const href = toHref(params, change)

	if (href !== toHref(params, {})) window.history.pushState(null, '', href)
}

/**
 * What the address tells the collection to show: `?record={id}` opens a record,
 * `?artist={id}` shows the records of one artist, and a param such as
 * `?decade=1970` filters them. Each change is a step in the history, so Back
 * undoes it, and a reload keeps it.
 */
export function useCollectionAddress() {
	const params = useSearchParams()

	return {
		/** The id of the open record, or `null`. */
		openId: params.get('record'),
		/** The id of the artist whose records show, or `null` for each record. */
		artistId: params.get('artist'),
		/** The filter of the records. */
		filter: readFilter(params),
		/** Shows the records that match `filter`, and no filter shows each one. */
		showFiltered: (filter: RecordFilter) => walk({ ...NO_FILTER, ...filter }),
		/** The address that opens a record, for a link. */
		recordHref: (id: string) => toHref(params, { record: id }),
		openRecord: (id: string) => walk({ record: id }),
		closeRecord: () => walk({ record: null }),
		/** The address of the records of an artist, for a link. It opens no record, and has no filter. */
		artistHref: (id: string) => toHref(params, { ...NO_FILTER, artist: id, record: null }),
		showArtist: (id: string) => walk({ ...NO_FILTER, artist: id, record: null }),
		/** Shows each record again. */
		showAll: () => walk({ ...NO_FILTER, artist: null, record: null }),
	}
}
