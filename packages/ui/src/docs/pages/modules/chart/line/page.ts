import type { PageSource } from '../../../../plugin/page-source.ts'

export default {
	examples: [
		'single-series',
		'multi-series',
		'hidden-series',
		'custom-colors',
		'dual-axis',
		'log-scale',
		'dashed-line',
		'time-axis',
		'date-labels',
		'category-dividers',
		'value-labels',
		'reference-labels',
		'reference-legend',
		'reference-notes',
		'reference-panel',
		{ file: 'animated', remount: 'replay' },
	],
} satisfies PageSource
