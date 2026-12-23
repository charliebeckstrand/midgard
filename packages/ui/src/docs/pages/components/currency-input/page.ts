import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { values: { clearable: [false, true] } },
	examples: ['currency-and-locale', 'no-fraction-digits', 'custom-precision', 'server-text'],
} satisfies PageSource
