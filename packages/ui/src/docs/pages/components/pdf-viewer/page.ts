import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { box: 'ratio', omit: ['highlightUnit', 'search'] },
	examples: [
		{ file: 'highlights', box: 'ratio' },
		{ file: 'driven-from-a-list', box: 'ratio' },
		{ file: 'fit-to-width', box: 'surface' },
		{ file: 'magnifier', box: 'ratio' },
		{ file: 'magnifier-settings', box: 'ratio' },
		{ file: 'search', box: 'ratio' },
		{ file: 'empty', box: 'surface' },
	],
} satisfies PageSource
