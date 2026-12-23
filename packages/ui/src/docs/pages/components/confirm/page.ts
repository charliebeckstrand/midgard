import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['open'] },
	examples: ['with-body-content', 'cancel-or-close', 'ask-with-a-hook'],
} satisfies PageSource
