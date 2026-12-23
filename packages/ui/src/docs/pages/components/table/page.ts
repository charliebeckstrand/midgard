import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['bleed'] },
	examples: ['caption-and-totals', 'loading', 'empty'],
} satisfies PageSource
