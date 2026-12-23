import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { omit: ['required'], values: { clearable: [false, true], truncate: [true, false] } },
	examples: ['with-descriptions'],
} satisfies PageSource
