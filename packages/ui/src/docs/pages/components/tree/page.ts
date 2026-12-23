import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['mount'] },
	examples: ['nested', 'rich-content', 'checkboxes', 'without-icons'],
} satisfies PageSource
