'use client'

import { useState } from 'react'
import { useA11yAnnouncements } from 'ui/hooks'
import type { VinylRecord } from '../types'

/** What the user selected on one page. */
type PageSelection = {
	/** The page that the user selected on. */
	page: string
	ids: ReadonlySet<string>
	/** The user started to select on a phone, where the rows have no checkboxes until then. */
	started: boolean
}

/** The records that the user selected, and the ways to change them. */
export type RecordSelection = {
	/** The selected records, in the order of the page. */
	records: readonly VinylRecord[]
	/** The user selects: a record is selected, or the rows of a phone have their checkboxes. */
	active: boolean
	/** The user started to select on a phone, so a press on a row selects it, and does not open the record. */
	started: boolean
	/** Gives the rows of a phone their checkboxes. */
	start: () => void
	/** Selects these records, and no other. */
	select: (ids: Iterable<string>) => void
	clear: () => void
}

/**
 * The records that the user selected, out of those that `page` shows. `page`
 * names what the address tells the collection to show. A different page starts
 * with no selection, so an action never takes a record that is not on view.
 */
export function useRecordSelection(shown: readonly VinylRecord[], page: string): RecordSelection {
	const [selection, setSelection] = useState<PageSelection>({
		page,
		ids: new Set(),
		started: false,
	})

	const samePage = selection.page === page

	const started = samePage && selection.started

	const records = samePage ? shown.filter(({ id }) => selection.ids.has(id)) : []

	const count = records.length

	// The first selected record mounts the bar that shows the number, so a live region tells it.
	useA11yAnnouncements(count > 0 ? `${count} selected` : undefined)

	return {
		records,
		active: started || count > 0,
		started,
		start: () => setSelection({ page, ids: new Set(), started: true }),
		select: (ids) => setSelection({ page, ids: new Set(ids), started }),
		clear: () => setSelection({ page, ids: new Set(), started: false }),
	}
}
