'use client'

import { Drawer, DrawerPanel } from 'ui/drawer'
import { useHeldOnClose } from 'ui/hooks'
import type { VinylRecord } from '../../types'
import { ChangeDrawers } from './change-drawers'
import { RecordPanel } from './record-panel'
import { useRecordChange } from './use-record-change'

/** Props for {@link RecordDrawer}. */
export type RecordDrawerProps = {
	/** The record to show, or `undefined` to close the drawer. */
	record?: VinylRecord
	onClose: () => void
}

/** The drawer of a record of the collection, and the drawers that edit it and choose its cover. */
export function RecordDrawer({ record, onClose }: RecordDrawerProps) {
	const open = record !== undefined

	// The record stays while the drawer closes.
	const shown = useHeldOnClose(record, open)

	const { change, startChange, endChange, removeRecord } = useRecordChange(record, onClose)

	return (
		<>
			<Drawer open={open} onOpenChange={(next) => next || onClose()}>
				<DrawerPanel height="fit" footer={false}>
					{shown && <RecordPanel record={shown} onChange={startChange} onRemove={removeRecord} />}
				</DrawerPanel>
			</Drawer>

			<ChangeDrawers change={change} onClose={endChange} />
		</>
	)
}
