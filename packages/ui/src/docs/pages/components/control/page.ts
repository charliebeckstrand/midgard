import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { omit: ['required'] },
	examples: ['required', 'nested-fields'],
} satisfies PageSource
