import { CoverDrawer } from '../cover-drawer'
import { EditDrawer } from '../edit-drawer'
import type { RecordChange } from './use-record-change'

/** Props for {@link ChangeDrawers}. */
type ChangeDrawersProps = {
	/** The change that is open, or `undefined` for none. */
	change?: RecordChange
	onClose: () => void
}

/** The drawers that edit a record and choose its cover. */
export function ChangeDrawers({ change, onClose }: ChangeDrawersProps) {
	return (
		<>
			<EditDrawer
				record={change?.part === 'fields' ? change.record : undefined}
				onClose={onClose}
			/>

			<CoverDrawer
				record={change?.part === 'cover' ? change.record : undefined}
				onClose={onClose}
			/>
		</>
	)
}
