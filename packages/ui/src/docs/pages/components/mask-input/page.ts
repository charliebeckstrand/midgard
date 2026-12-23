import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { values: { clearable: [false, true] } },
	examples: ['international-phone', 'postal-code', 'custom-format'],
} satisfies PageSource
