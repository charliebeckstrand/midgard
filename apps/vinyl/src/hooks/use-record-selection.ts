'use client'

import { useState } from 'react'
import type { VinylRecord } from '../types'

/** What the user selected on one page. */
type PageSelection = {
	/** The page that the user selected on. */
	page: string
	/** The selected ids, in the order of the presses. */
	ids: ReadonlySet<string>
	/** The user selects, also while no record is selected. */
	active: boolean
}

/** The records that the user selected, and the ways to change them. */
export type RecordSelection = {
	/** The selected records, in the order of the page. */
	records: readonly VinylRecord[]
	/** The selected records, the last one that the user selected at the end. */
	picked: readonly VinylRecord[]
	/** The user selects, so a press on a record selects it, and does not open it. */
	active: boolean
	/** Starts a selection with no record. */
	start: () => void
	/** Selects these records, and no other. */
	select: (ids: Iterable<string>) => void
	/** Selects a record, or lets go of it. */
	toggle: (id: string) => void
	/** Ends this selection if it is still current. */
	clear: () => void
}

/**
 * The records that the user selected, out of those that `page` shows. `page`
 * names what the address tells the collection to show. A different page starts
 * with no selection, so an action never takes a record that is not on view, and
 * Back does not bring the old selection back. On one page, only `clear` ends the
 * selection, so a user who lets go of the last record can select another one.
 */
export function useRecordSelection(shown: readonly VinylRecord[], page: string): RecordSelection {
	const [selection, setSelection] = useState<PageSelection>({
		page,
		ids: new Set(),
		active: false,
	})

	const { ids, active } = selection

	// A move or removal can finish after the user selects the same ids again.
	const clear = () =>
		setSelection((present) =>
			present === selection ? { page, ids: new Set(), active: false } : present,
		)

	const select = (next: Iterable<string>) =>
		setSelection({ page, ids: new Set(next), active: true })

	// React renders again before it shows this render, so the new page never has the old selection.
	if (selection.page !== page) clear()

	const selected = new Map<string, VinylRecord>()

	if (ids.size > 0) {
		for (const record of shown) {
			if (ids.has(record.id)) selected.set(record.id, record)
		}
	}

	const picked: VinylRecord[] = []

	for (const id of ids) {
		const record = selected.get(id)

		if (record) picked.push(record)
	}

	return {
		records: [...selected.values()],
		picked,
		active,
		start: () => select([]),
		select,
		toggle: (id) =>
			setSelection((present) => {
				const next = new Set(present.ids)

				if (!next.delete(id)) next.add(id)

				return { page, ids: next, active: true }
			}),
		clear,
	}
}
