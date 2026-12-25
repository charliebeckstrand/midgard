import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	tabs: ['Form', 'Filters'],
	examples: [
		'required-fields',
		'validation',
		'server-checks',
		'repeating-fields',
		'checkboxes',
		'server-errors',
		'form-error',
		{
			file: 'success-and-failure',
			controls: { fail: { label: 'Simulate a server error', start: false } },
		},
		'unsaved-changes',
		'guard',
		'draft',
		'controlled-values',
	],
} satisfies PageSource
