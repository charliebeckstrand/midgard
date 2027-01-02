'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { useMemo } from 'react'
import type { FilterKey, RecordFilter } from '../utilities/record-filter'
import { FILTER_KEYS, readFilter } from '../utilities/record-filter'

/** The params of the address: the open record, the form that edits it, the folder or the artist whose records the page shows, and the filter. */
type AddressParam = 'record' | 'edit' | 'folder' | 'artist' | FilterKey

/** A change of the address. `null` removes a param, and a list writes the param once for each value. */
type AddressChange = Partial<Record<AddressParam, string | readonly string[] | null>>

/** The change that closes the open record, and its form. */
const NO_RECORD: AddressChange = { record: null, edit: null }

/** The change that removes each filter. */
const NO_FILTER: AddressChange = Object.fromEntries(FILTER_KEYS.map((key) => [key, null]))

/** The change that shows each record, and opens none. The page of a folder or of an artist starts from it. */
const EACH_RECORD: AddressChange = { ...NO_FILTER, ...NO_RECORD, folder: null, artist: null }

/**
 * The search of the address at this moment. `useSearchParams` gives a step in the history
 * only when Next finishes it, in the same form.
 */
export function currentSearch() {
	return new URLSearchParams(window.location.search).toString()
}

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

	// The form belongs to the record, so it comes after it.
	const edit = next.get('edit')

	if (edit !== null) {
		next.delete('edit')

		next.append('edit', edit)
	}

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
 * The address behind the viewer. Each link sets or removes the record, so
 * opening a record need not change the links or the filter of the page.
 */
export function useCollectionAddress() {
	const path = usePathname()

	const search = toHref('', useSearchParams(), NO_RECORD)

	return useMemo(() => pageAddress(path, new URLSearchParams(search)), [path, search])
}

function pageAddress(path: string, params: URLSearchParams) {
	return {
		/** The id of the artist whose records show, or `null` for no artist. */
		artistId: params.get('artist'),
		/** The id of the folder whose records show, `NO_FOLDER` for those in none, or `null` for each record. An artist goes before it. */
		folderId: readFolder(params),
		/** The filter of the records. */
		filter: readFilter(params),
		/** Shows the records that match `filter`, and no filter shows each one. It opens no record. */
		showFiltered: (filter: RecordFilter) => walk({ ...NO_FILTER, ...NO_RECORD, ...filter }),
		/** The address that opens a record, for a link. */
		recordHref: (id: string) => toHref(path, params, { record: id }),
		openRecord: (id: string) => walk({ ...NO_RECORD, record: id }),
		closeRecord: () => walk(NO_RECORD),
		/** If the address names the record now. */
		isOpen: (id: string) => new URLSearchParams(window.location.search).get('record') === id,
		/** Opens or closes the form that edits the open record. */
		setEditing: (editing: boolean) => walk({ edit: editing ? 'true' : null }),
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
