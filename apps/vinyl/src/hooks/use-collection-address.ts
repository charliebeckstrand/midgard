'use client'

import { useSearchParams } from 'next/navigation'

/** The params of the address: the open record, and the artist whose records the page shows. */
type AddressParam = 'record' | 'artist'

/** The address of the page after `change`, where `null` removes a param. It keeps each other param. */
function toHref(params: URLSearchParams, change: Partial<Record<AddressParam, string | null>>) {
	const next = new URLSearchParams(params)

	for (const [param, value] of Object.entries(change)) {
		if (value === null) next.delete(param)
		else next.set(param, value)
	}

	return next.size === 0 ? '/' : `/?${next}`
}

/**
 * Writes the address with the History API and not with the router, because the
 * page reads the collection on the server, and a step of the router reads it
 * again. Next gives the new address to `useSearchParams`.
 */
function walk(change: Parameters<typeof toHref>[1]) {
	window.history.pushState(null, '', toHref(new URLSearchParams(window.location.search), change))
}

/**
 * What the address tells the collection to show: `?record={id}` opens a record,
 * and `?artist={id}` shows the records of one artist. Each change is a step in
 * the history, so Back undoes it, and a reload keeps it.
 */
export function useCollectionAddress() {
	const params = useSearchParams()

	return {
		/** The id of the open record, or `null`. */
		openId: params.get('record'),
		/** The id of the artist whose records show, or `null` for each record. */
		artistId: params.get('artist'),
		/** The address that opens a record, for a link. */
		recordHref: (id: string) => toHref(params, { record: id }),
		openRecord: (id: string) => walk({ record: id }),
		closeRecord: () => walk({ record: null }),
		/** The address of the records of an artist, for a link. It opens no record. */
		artistHref: (id: string) => toHref(params, { artist: id, record: null }),
		showArtist: (id: string) => walk({ artist: id, record: null }),
		/** Shows each record again. */
		showAll: () => walk({ artist: null, record: null }),
	}
}
