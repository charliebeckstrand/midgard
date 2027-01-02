'use client'

import { useSharedId } from '../../hooks/use-shared-id'
import { DetailsButton } from '../record-view'
import { RecordCopyFacts } from './record-copy-facts'
import type { RecordMenuProps } from './record-menu'
import { RecordMenu } from './record-menu'

/** Props for {@link RecordActions}. */
type RecordActionsProps = RecordMenuProps & {
	/** Fires when the reader goes to the records of the folder, which are on the page. */
	onLeave?: () => void
}

/** The buttons for a record of the collection: its facts, and the menu that its owner has. */
export function RecordActions({ record, onEdit, onRemove, onLeave }: RecordActionsProps) {
	const isShared = useSharedId() !== undefined

	return (
		<>
			<DetailsButton>
				<RecordCopyFacts record={record} onLeave={onLeave} />
			</DetailsButton>

			{!isShared && <RecordMenu record={record} onEdit={onEdit} onRemove={onRemove} />}
		</>
	)
}
