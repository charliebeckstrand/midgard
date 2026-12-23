import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['closable', 'announceOnMount', 'color'] },
	examples: ['with-description', 'with-actions', 'color', { file: 'controlled', remount: 'reset' }],
} satisfies PageSource
