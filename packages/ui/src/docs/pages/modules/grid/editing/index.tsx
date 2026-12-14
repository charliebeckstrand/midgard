import type { GridEditableOptions } from 'ui/modules/grid'
import { Example } from '../../../../kit/index.ts'
import AsyncCommit from './async-commit.tsx'
import BulkEdit from './bulk-edit.tsx'
import CellScopeAndSpreadsheetKeys from './cell-scope-and-spreadsheet-keys.tsx'
import Editable from './editable.tsx'
import EditorTypes from './editor-types.tsx'
import type { AddControl } from './new-row.tsx'
import NewRow from './new-row.tsx'
import PasteAndFill from './paste-and-fill.tsx'
import RowForm from './row-form.tsx'
import UndoAndRedo from './undo-and-redo.tsx'

const commitOnOptions: { value: NonNullable<GridEditableOptions['commitOn']>; label: string }[] = [
	{ value: 'explicit', label: 'Keys' },
	{ value: 'leaveEditor', label: 'Leave cell' },
	{ value: 'leaveGrid', label: 'Leave grid' },
]

const positions: { value: 'top' | 'bottom'; label: string }[] = [
	{ value: 'top', label: 'Top' },
	{ value: 'bottom', label: 'Bottom' },
]

const addControls: { value: AddControl; label: string }[] = [
	{ value: 'button', label: 'Button' },
	{ value: 'custom', label: 'Custom' },
	{ value: 'none', label: 'Enter only' },
]

export default function EditableTab() {
	return (
		<>
			<Example of={Editable} />
			<Example
				of={CellScopeAndSpreadsheetKeys}
				controls={{ commitOn: { label: 'Commit on', start: 'explicit', options: commitOnOptions } }}
			/>
			<Example of={RowForm} />
			<Example of={AsyncCommit} />
			<Example of={UndoAndRedo} />
			<Example of={PasteAndFill} />
			<Example
				of={NewRow}
				controls={{
					position: { label: 'New row position', start: 'bottom', options: positions },
					addControl: { label: 'Add control', start: 'button', options: addControls },
				}}
			/>
			<Example of={EditorTypes} />
			<Example of={BulkEdit} />
		</>
	)
}
