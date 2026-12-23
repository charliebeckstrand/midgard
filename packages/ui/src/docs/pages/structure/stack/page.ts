import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['as', 'wrap'] },
	examples: ['wrap', 'column'],
} satisfies PageSource
