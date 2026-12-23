import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['mount'] },
	examples: ['with-content-panels', 'with-descriptions', 'invalid-step'],
} satisfies PageSource
