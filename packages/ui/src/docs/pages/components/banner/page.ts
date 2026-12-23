import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['closable', 'sticky', 'announceOnMount', 'color'] },
	examples: [
		'with-description',
		'with-actions',
		'color',
		'sticky',
		{ file: 'controlled', remount: 'reset' },
	],
} satisfies PageSource
