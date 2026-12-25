import type { PageSource } from '../../../../plugin/page-source.ts'

export default {
	examples: [
		'multi-series',
		'named-points',
		'select-points',
		{ file: 'animated', remount: 'replay' },
	],
} satisfies PageSource
