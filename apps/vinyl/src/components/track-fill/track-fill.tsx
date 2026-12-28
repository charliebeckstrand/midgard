'use client'

import { focusManager } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'
import { useSharedId } from '../../hooks/use-shared-id'
import { useFillTracks, useSavedTracks } from '../../queries/tracks-queries'
import type { VinylRecord } from '../../types'

/** Props for {@link TrackFill}. */
export type TrackFillProps = {
	/** Each record of the collection. */
	records: readonly VinylRecord[]
}

/** Fills in the tracks while it is on the page. It is a component of its own, so the records do not render again with each save. */
function Fill({ records }: TrackFillProps) {
	useFillTracks(records)

	return null
}

/**
 * Reads the tracks of the collection once the page shows, and keeps them, so the
 * drawer of a record opens with its tracks. On the page of the user, it also
 * fills in those that the collection does not have, while the page is visible. It shows nothing.
 */
export function TrackFill({ records }: TrackFillProps) {
	useSavedTracks()

	const isVisible = useSyncExternalStore(
		focusManager.subscribe,
		() => focusManager.isFocused(),
		() => false,
	)

	const isShared = useSharedId() !== undefined

	return isVisible && !isShared ? <Fill records={records} /> : null
}
