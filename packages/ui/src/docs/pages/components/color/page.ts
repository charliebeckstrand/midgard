import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { component: 'ColorPicker', omit: ['format'] },
	examples: ['inline-panel', 'custom-swatches', 'object-value'],
} satisfies PageSource
