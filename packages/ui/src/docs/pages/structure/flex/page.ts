import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { omit: ['as', 'wrap'] },
	examples: ['wrap', 'row', 'align-and-justify', 'equal', 'responsive-direction', 'with-actions'],
} satisfies PageSource
