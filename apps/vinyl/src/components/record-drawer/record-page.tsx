'use client'

import type { VinylRecord } from '../../types'
import { SearchReturnContext } from '../album-panel'
import { EditDrawer } from '../edit-drawer'
import { RecordPanel } from './record-panel'
import { useRecordChange } from './use-record-change'

/** Props for {@link RecordPage}. */
export type RecordPageProps = {
	record: VinylRecord
	/** Goes back to the results, as after the reader removes the record. */
	onReturn: () => void
	/** Fires when the reader goes to the records of an artist or a folder, which are on the page. */
	onLeave: () => void
}

/** A record of the collection in the search, and the drawer that edits it. */
export function RecordPage({ record, onReturn, onLeave }: RecordPageProps) {
	const { edited, startEdit, endEdit, removeRecord } = useRecordChange(record, onReturn)

	return (
		<SearchReturnContext value={onReturn}>
			<RecordPanel record={record} onEdit={startEdit} onRemove={removeRecord} onLeave={onLeave} />

			<EditDrawer record={edited} onClose={endEdit} />
		</SearchReturnContext>
	)
}
