'use client'

import { useState } from 'react'
import type { VinylRecord } from '../types'

/** What the user selected on one page. */
type PageSelection = {
	/** The page that the user selected on. */
	page: string
	ids: ReadonlySet<string>
	/** The user pressed "Select", which only a phone has. */
	started: boolean
}

/** The records that the user selected, and the ways to change them. */
export type RecordSelection = {
	/** The selected records, in the order of the page. */
	records: readonly VinylRecord[]
	/** The user selects: a record is selected, or the user started to select on a phone. The rows of a phone then have their checkboxes. */
	active: boolean
	/** The user started to select on a phone, so a press on a row selects it, and does not open the record. */
	started: boolean
	/** Starts a selection on a phone, with no record. */
	start: () => void
	/** Selects these records, and no other. */
	select: (ids: Iterable<string>) => void
	clear: () => void
}

/**
 * The records that the user selected, out of those that `page` shows. `page`
 * names what the address tells the collection to show. A different page starts
 * with no selection, so an action never takes a record that is not on view, and
 * Back does not bring the old selection back.
 */
export function useRecordSelection(shown: readonly VinylRecord[], page: string): RecordSelection {
	const [selection, setSelection] = useState<PageSelection>({
		page,
		ids: new Set(),
		started: false,
	})

	const { ids, started } = selection

	const clear = () => setSelection({ page, ids: new Set(), started: false })

	// React renders again before it shows this render, so the new page never has the old selection.
	if (selection.page !== page) clear()

	const records = shown.filter(({ id }) => ids.has(id))

	return {
		records,
		active: started || records.length > 0,
		started,
		start: () => setSelection({ page, ids: new Set(), started: true }),
		select: (next) => setSelection({ page, ids: new Set(next), started }),
		clear,
	}
}
