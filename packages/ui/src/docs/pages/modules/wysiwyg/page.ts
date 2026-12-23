import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { omit: ['aria-autocomplete', 'aria-haspopup'] },
	examples: [
		'with-toolbar',
		'with-headings',
		'wrapped',
		'separated',
		'controlled',
		'with-actions',
		'with-ranges',
		'with-completions',
		'keyboard-shortcuts',
		'max-height',
	],
} satisfies PageSource
