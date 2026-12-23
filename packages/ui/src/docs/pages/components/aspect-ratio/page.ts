import type { PageSource } from '../../../plugin/page-source.ts'
import { ratios } from './ratios.ts'

export default {
	playground: { values: { ratio: ratios } },
	examples: ['custom-ratio'],
} satisfies PageSource
