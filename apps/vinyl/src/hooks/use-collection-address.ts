'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import type { FilterKey, RecordFilter } from '../utilities/record-filter'
import { FILTER_KEYS, readFilter } from '../utilities/record-filter'

/** The params of the address: the open record, the folder or the artist whose records the page shows, and the filter. */
type AddressParam = 'record' | 'folder' | 'artist' | FilterKey

/** A change of the address. `null` removes a param, and a list writes the param once for each value. */
type AddressChange = Partial<Record<AddressParam, string | readonly string[] | null>>

/** The change that removes each filter. */
const NO_FILTER: AddressChange = Object.fromEntries(FILTER_KEYS.map((key) => [key, null]))

/** The change that shows each record, and opens none. The page of a folder or of an artist starts from it. */
const EACH_RECORD: AddressChange = { ...NO_FILTER, folder: null, artist: null, record: null }

/** An artist takes precedence over a folder in the same address. */
function readFolder(params: URLSearchParams) {
	return params.has('artist') ? null : params.get('folder')
}

/** The address of the page at `path` after `change`. It keeps each other param. */
function toHref(path: string, params: URLSearchParams, change: AddressChange) {
	const next = new URLSearchParams(params)

	for (const [param, value] of Object.entries(change)) {
		next.delete(param)

		for (const one of [value ?? []].flat()) next.append(param, one)
	}

	// One order of the params, so that the order of the changes does not show in the address.
	next.sort()

	return next.size === 0 ? path : `${path}?${next}`
}

/**
 * Writes the address with the History API and not with the router, because the
 * page reads the collection on the server, and a step of the router reads it
 * again. Next gives the new address to `useSearchParams`. A change that keeps
 * the address is no step in the history.
 */
function walk(change: AddressChange) {
	const { pathname, search } = window.location

	const params = new URLSearchParams(search)

	const href = toHref(pathname, params, change)

	if (href !== toHref(pathname, params, {})) window.history.pushState(null, '', href)
}

/**
 * What the address tells the collection to show: `?record={id}` opens a record,
 * `?folder={id}` or `?artist={id}` shows the records of one folder or of one
 * artist, and a param such as `?decade=1970` filters them. Each change is a step
 * in the history, so Back undoes it, and a reload keeps it.
 */
export function useCollectionAddress() {
	const params = useSearchParams()

	const path = usePathname()

	return {
		/** The id of the open record, or `null`. */
		openId: params.get('record'),
		/** The id of the artist whose records show, or `null` for no artist. */
		artistId: params.get('artist'),
		/** The id of the folder whose records show, `NO_FOLDER` for those in none, or `null` for each record. An artist goes before it. */
		folderId: readFolder(params),
		/** The filter of the records. */
		filter: readFilter(params),
		/** Shows the records that match `filter`, and no filter shows each one. */
		showFiltered: (filter: RecordFilter) => walk({ ...NO_FILTER, ...filter }),
		/** The address that opens a record, for a link. */
		recordHref: (id: string) => toHref(path, params, { record: id }),
		openRecord: (id: string) => walk({ record: id }),
		closeRecord: () => walk({ record: null }),
		/** The address of the records of an artist, for a link. It opens no record, and has no filter. */
		artistHref: (id: string) => toHref(path, params, { ...EACH_RECORD, artist: id }),
		showArtist: (id: string) => walk({ ...EACH_RECORD, artist: id }),
		/** The address of the records of a folder, for a link. It opens no record, and has no filter. */
		folderHref: (id: string) => toHref(path, params, { ...EACH_RECORD, folder: id }),
		showFolder: (id: string) => walk({ ...EACH_RECORD, folder: id }),
		/** Leave the deleted folder only if the address still shows it when the request ends. */
		leaveDeletedFolder: (id: string) => {
			const { pathname, search } = window.location

			if (pathname === path && readFolder(new URLSearchParams(search)) === id) walk(EACH_RECORD)
		},
		/** The address of each record, for a link. */
		allHref: toHref(path, params, EACH_RECORD),
		/** Shows each record again. */
		showAll: () => walk(EACH_RECORD),
	}
}
