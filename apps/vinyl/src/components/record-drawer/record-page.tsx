'use client'

import type { VinylRecord } from '../../types'
import { SearchReturnContext } from '../album-panel'
import { ChangeDrawers } from './change-drawers'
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

/** A record of the collection in the search, and the drawers that edit it and choose its cover. */
export function RecordPage({ record, onReturn, onLeave }: RecordPageProps) {
	const { change, startChange, endChange, removeRecord } = useRecordChange(record, onReturn)

	return (
		<SearchReturnContext value={onReturn}>
			<RecordPanel
				record={record}
				onChange={startChange}
				onRemove={removeRecord}
				onLeave={onLeave}
			/>

			<ChangeDrawers change={change} onClose={endChange} />
		</SearchReturnContext>
	)
}
