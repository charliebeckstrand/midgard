import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: {
		box: 'ratio',
		values: { closable: [false, true], controls: [false, true], thumbnails: [false, true] },
	},
	examples: [{ file: 'single-photo', box: 'ratio' }],
} satisfies PageSource
