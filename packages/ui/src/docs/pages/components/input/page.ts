import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { values: { clearable: [false, true] } },
	examples: ['with-prefix', 'with-suffix', 'clearable'],
} satisfies PageSource
