import type { GridEditableOptions } from 'ui/modules/grid'
import type { PageSource } from '../../../../plugin/page-source.ts'
import type { AddControl } from './new-row.tsx'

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

export default {
	examples: [
		'editable',
		{
			file: 'cell-scope-and-spreadsheet-keys',
			controls: { commitOn: { label: 'Commit on', start: 'explicit', options: commitOnOptions } },
		},
		'row-form',
		'async-commit',
		'undo-and-redo',
		'paste-and-fill',
		{
			file: 'new-row',
			controls: {
				position: { label: 'New row position', start: 'bottom', options: positions },
				addControl: { label: 'Add control', start: 'button', options: addControls },
			},
		},
		'editor-types',
		'bulk-edit',
	],
} satisfies PageSource
