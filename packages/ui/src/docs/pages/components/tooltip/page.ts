import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['open'] },
	examples: ['tooltip-prop', 'interactive-content', 'in-a-group', 'held-open'],
} satisfies PageSource
