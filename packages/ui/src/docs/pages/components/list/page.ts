import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['handle', 'disabled'] },
	examples: [
		'interactive-rows',
		'sortable',
		'handle-at-the-end',
		'horizontal',
		'with-descriptions',
	],
} satisfies PageSource
