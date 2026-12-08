'use client'

import { useCallback, useSyncExternalStore } from 'react'
import { matchesMediaQuery, subscribeMediaQuery } from '../utilities/media-query'

/** The value of each query in the server render and in the hydration render: no match. */
function getServerSnapshot(): boolean {
	return false
}

/**
 * Whether `query` matches the viewport. The value is live: a change of the
 * match renders the caller again.
 *
 * @remarks
 * The value is `false` on the server and in the hydration render. When the
 * query matches in the browser, the value changes to `true` after the
 * hydration, and the caller renders again. Thus write the query so that a wide
 * viewport with a mouse does not match it, such as `PHONE_QUERY` or
 * `NO_HOVER_QUERY`. Then that viewport does not render again after the
 * hydration.
 *
 * @param query - A CSS media query.
 * @returns `true` when `query` matches the viewport.
 */
export function useMediaQuery(query: string): boolean {
	const subscribe = useCallback(
		(callback: () => void) => subscribeMediaQuery(query, callback),
		[query],
	)

	const getSnapshot = useCallback(() => matchesMediaQuery(query), [query])

	return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)
}
