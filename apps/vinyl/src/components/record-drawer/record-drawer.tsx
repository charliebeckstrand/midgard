'use client'

import { Drawer, DrawerPanel } from 'ui/drawer'
import { useHeldOnClose } from 'ui/hooks'
import type { VinylRecord } from '../../types'
import { EditDrawer } from '../edit-drawer'
import { RecordPanel } from './record-panel'
import { useRecordChange } from './use-record-change'

/** Props for {@link RecordDrawer}. */
export type RecordDrawerProps = {
	/** The record to show, or `undefined` to close the drawer. */
	record?: VinylRecord
	onClose: () => void
}

/** The drawer of a record of the collection, and the drawer that edits it. */
export function RecordDrawer({ record, onClose }: RecordDrawerProps) {
	const open = record !== undefined

	// The record stays while the drawer closes.
	const shown = useHeldOnClose(record, open)

	const { edited, startEdit, endEdit, removeRecord } = useRecordChange(record, onClose)

	return (
		<>
			<Drawer open={open} onOpenChange={(next) => next || onClose()}>
				<DrawerPanel height="fit" footer={false} dim="backdrop">
					{shown && <RecordPanel record={shown} onEdit={startEdit} onRemove={removeRecord} />}
				</DrawerPanel>
			</Drawer>

			<EditDrawer record={edited} onClose={endEdit} />
		</>
	)
}
