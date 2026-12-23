import type { PageSource } from '../../../../plugin/page-source.ts'

export default {
	examples: [
		'bar-and-line',
		'bar-values',
		'with-area',
		'dual-axis',
		{ file: 'animated', remount: 'replay' },
	],
} satisfies PageSource
