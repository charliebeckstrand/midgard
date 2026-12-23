import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { values: { clearable: [false, true] } },
	examples: ['wrap', 'max-tags', 'rejected-tags'],
} satisfies PageSource
