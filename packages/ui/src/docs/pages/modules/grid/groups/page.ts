import type { PageSource } from '../../../../plugin/page-source.ts'

// The column groups, which band a run of columns, come first. The row groups,
// which collect the rows by the value of a column, come after them.
export default {
	examples: [
		'column-groups',
		'collapsible-groups',
		'group-editor',
		'row-groups',
		'collapsed-groups',
		'row-sections',
		'aggregation-and-totals',
		'row-manager',
		'server-grouping',
	],
} satisfies PageSource
