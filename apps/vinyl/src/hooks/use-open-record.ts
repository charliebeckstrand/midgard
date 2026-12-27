'use client'

import { useSearchParams } from 'next/navigation'

/** The param of the address that names the open record. */
const RECORD = 'record'

/** The address of the page with one record open, or with none for `null`. It keeps each other param. */
function toHref(params: URLSearchParams, id: string | null): string {
	const next = new URLSearchParams(params)

	if (id === null) next.delete(RECORD)
	else next.set(RECORD, id)

	return next.size === 0 ? '/' : `/?${next}`
}

/**
 * Writes the address with the History API and not with the router, because the
 * page reads the collection on the server, and a step of the router reads it
 * again. Next gives the new address to `useSearchParams`.
 */
function walk(id: string | null) {
	window.history.pushState(null, '', toHref(new URLSearchParams(window.location.search), id))
}

/**
 * The record that the address opens, as `?record={id}`. Each open is a step in
 * the history, so Back closes the record, and a reload opens it again.
 */
export function useOpenRecord() {
	const params = useSearchParams()

	return {
		/** The id of the open record, or `null`. */
		openId: params.get(RECORD),
		/** The address that opens a record, for a link. */
		recordHref: (id: string) => toHref(params, id),
		openRecord: (id: string) => walk(id),
		closeRecord: () => walk(null),
	}
}
