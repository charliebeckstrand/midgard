import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	box: 'column',
	playground: { values: { clearable: [false, true] }, ranges: { minQueryLength: { min: 1 } } },
	examples: ['custom-provider', 'coordinates', 'suggestions-on-focus', 'business-search'],
} satisfies PageSource
