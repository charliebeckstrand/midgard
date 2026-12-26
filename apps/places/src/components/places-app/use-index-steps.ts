'use client'

import { useCallback, useMemo, useState } from 'react'
import type { Located, MapRecord, RecordKind } from '../../types'
import type { PlaceSelection } from '../../utilities/places-url'
import { NOTHING_SELECTED, selectedIds } from '../../utilities/places-url'
import type { PlaceView } from '../../utilities/places-view'
import type { PlaceLocationHandle } from './use-place-location'

/** What {@link useIndexSteps} reads and moves. */
export type IndexStepsOptions = {
	/** The kind whose index is open, or `null`. */
	listing: RecordKind | null
	selected: PlaceSelection
	/** Every place and trip. */
	located: readonly MapRecord[]
	/** The view that the map shows. */
	view: PlaceView
	/** Opens one record in its own view, as a step of the index `from`. */
	openRecord: (kind: RecordKind, record: Located, from: RecordKind | null) => void
	openAt: PlaceLocationHandle['openAt']
}

/** The two steps of an open index: its list, and one record. */
export type IndexSteps = {
	/** The record that the reader went into, or `null` on the list. */
	opened: MapRecord | null
	/** Goes from the list into one of its records. */
	openFromList: (kind: RecordKind, record: Located) => void
	/** Goes back from a record to the list. */
	backToList: () => void
}

/**
 * The steps between the list of an index (My places or My trips) and a record
 * of it.
 *
 * A record takes the map to its own view, and the regions in the list follow
 * the view. The way back thus also restores the view that the list was on. If
 * it did not, the list would come back with other regions and without the
 * region that the reader picked. After a reload on a record that view is not
 * known, so the map stays where it is.
 *
 * `opened` is read out of the live records, so an edit shows in the open drawer
 * and a delete returns the reader to the list.
 */
export function useIndexSteps({
	listing,
	selected,
	located,
	view,
	openRecord,
	openAt,
}: IndexStepsOptions): IndexSteps {
	const [listView, setListView] = useState<PlaceView | null>(null)

	const opened = useMemo(() => {
		if (listing === null) return null

		const [id] = selectedIds(selected)

		return located.find((record) => record.id === id) ?? null
	}, [listing, selected, located])

	const openFromList = useCallback(
		(kind: RecordKind, record: Located) => {
			setListView(view)

			openRecord(kind, record, listing)
		},
		[view, listing, openRecord],
	)

	const backToList = useCallback(
		() => openAt(listView ?? view, NOTHING_SELECTED, listing),
		[listView, view, listing, openAt],
	)

	return { opened, openFromList, backToList }
}
