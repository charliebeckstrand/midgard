import { useState } from 'react'
import { useAskToRemove } from '../../hooks/use-ask-to-remove'
import { useRemoveRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'

/**
 * What the menu of an open record does: it opens the drawer that edits the
 * record, or removes it.
 *
 * @param record - The record that shows, or `undefined` for none.
 * @param onClose - Closes the record, before it goes from the collection.
 */
export function useRecordChange(record: VinylRecord | undefined, onClose: () => void) {
	// The record as the edit found it. A new read of the list can bring an edit from a second
	// device. The form does not take it for a change of its own.
	const [edited, setEdited] = useState<VinylRecord>()

	// A step of the history can show another record.
	if (edited !== undefined && edited.id !== record?.id) setEdited(undefined)

	const askToRemove = useAskToRemove()

	const remove = useRemoveRecords()

	return {
		/** The record that the drawer edits, or `undefined` for none. */
		edited,
		startEdit: setEdited,
		endEdit: () => setEdited(undefined),
		removeRecord: async (record: VinylRecord) => {
			if (!(await askToRemove([record]))) return

			onClose()

			remove.mutate([record])
		},
	}
}
