import { useState } from 'react'
import { useAskToRemove } from '../../hooks/use-ask-to-remove'
import { useRemoveRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'

/** The drawer that changes a record, and the record as it was at the open. */
export type RecordChange = { part: 'fields' | 'cover'; record: VinylRecord }

/**
 * What the menu of an open record does: it opens the drawers that change the
 * record, or removes it.
 *
 * @param record - The record that shows, or `undefined` for none.
 * @param onClose - Closes the record, before it goes from the collection.
 */
export function useRecordChange(record: VinylRecord | undefined, onClose: () => void) {
	// The record as the edit found it. A new read of the list can bring an edit from a second
	// device. The form does not take it for a change of its own.
	const [change, setChange] = useState<RecordChange>()

	// A step of the history can show another record.
	if (change !== undefined && change.record.id !== record?.id) setChange(undefined)

	const askToRemove = useAskToRemove()

	const remove = useRemoveRecords()

	return {
		change,
		startChange: setChange,
		endChange: () => setChange(undefined),
		removeRecord: async (record: VinylRecord) => {
			if (!(await askToRemove([record]))) return

			onClose()

			remove.mutate([record.id])
		},
	}
}
