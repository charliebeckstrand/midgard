import type { PageSource } from '../../../plugin/page-source.ts'

export default {
	tabs: [
		'Variants',
		'Sorting',
		'Selection',
		'Events',
		'Reordering',
		'Resizing',
		'Expansion',
		'Groups',
		'Pinning',
		'Locking',
		'Filters',
		'Header',
		'Footer',
		'Toolbar',
		'Export',
		'Sparkline',
		'Pagination',
		'Virtualization',
		'State',
		'Editing',
	],
	playground: {
		omit: [
			'groupTotalRow',
			'grandTotalRow',
			'navigable',
			'range',
			'resizable',
			'truncate',
			'loading',
		],
	},
} satisfies PageSource
