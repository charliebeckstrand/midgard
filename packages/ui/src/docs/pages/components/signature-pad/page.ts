import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	playground: { values: { clearable: [false, true] }, add: ['placeholder'] },
	examples: ['preview-and-download', 'imperative-handle', 'stroke-style'],
} satisfies PageSource
