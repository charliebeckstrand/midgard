import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['mount'] },
	examples: ['default-open', 'trigger-label'],
} satisfies PageSource
