import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { box: 'surface', omit: ['columns'] },
	examples: [
		{ file: 'query', box: 'surface' },
		{ file: 'build-and-save', box: 'surface' },
		{
			file: 'tile-errors',
			box: 'surface',
			controls: { fail: { label: 'Simulate a widget error', start: false } },
		},
	],
} satisfies PageSource
