import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { omit: ['required'], values: { clearable: [false, true] } },
	examples: ['with-descriptions', 'custom-summary', 'creatable', 'virtualized', 'loading'],
} satisfies PageSource
