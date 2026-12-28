'use client'

import { useState } from 'react'
import type { VinylRecord } from '../types'

/** What the user selected on one page. */
type PageSelection = {
	/** The page that the user selected on. */
	page: string
	ids: ReadonlySet<string>
	/** The user pressed "Select", and no record is selected yet. */
	started: boolean
}

/** The records that the user selected, and the ways to change them. */
export type RecordSelection = {
	/** The selected records, in the order of the page. */
	records: readonly VinylRecord[]
	/** The user selects, so a press on a record selects it, and does not open it. */
	active: boolean
	/** Starts a selection with no record. */
	start: () => void
	/** Selects these records, and no other. With none, the selection ends. */
	select: (ids: Iterable<string>) => void
	/** Selects a record, or lets go of it. The selection ends with its last record. */
	toggle: (id: string) => void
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

	const select = (next: Iterable<string>) =>
		setSelection({ page, ids: new Set(next), started: false })

	return {
		records,
		active: started || records.length > 0,
		start: () => setSelection({ page, ids: new Set(), started: true }),
		select,
		toggle: (id) => {
			const next = new Set(ids)

			if (!next.delete(id)) next.add(id)

			select(next)
		},
		clear,
	}
}
