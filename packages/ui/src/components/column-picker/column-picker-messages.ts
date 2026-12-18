import { defineMessages } from '../../primitives/intl/intl-messages'
import type { MessageSet } from '../../primitives/intl/types'

type Values = {
	selectAll: Record<never, never>
	deselectAll: Record<never, never>
	search: { label: string }
	searchPlaceholder: Record<never, never>
	count: { total: number }
	filteredCount: { visible: number; total: number }
	empty: Record<never, never>
	noMatches: Record<never, never>
	prompt: Record<never, never>
	trail: Record<never, never>
}

/**
 * The messages of a column picker: the bulk actions, the search, the count,
 * and the text that a column shows in place of its rows.
 *
 * @internal
 */
export const columnPickerMessages: MessageSet<Values> = defineMessages<Values>({
	selectAll: {
		id: 'ui.columnPicker.selectAll',
		defaultMessage: 'Select all',
		description: 'The button that selects each enabled row that a column of a column picker shows.',
	},
	deselectAll: {
		id: 'ui.columnPicker.deselectAll',
		defaultMessage: 'Deselect all',
		description:
			'The button that clears the selection of each enabled row that a column of a column picker shows.',
	},
	search: {
		id: 'ui.columnPicker.search',
		defaultMessage: 'Search {label}',
		description:
			'The accessible name of the search box of a column. {label} is the name of the level of the column, such as "Companies".',
	},
	searchPlaceholder: {
		id: 'ui.columnPicker.searchPlaceholder',
		defaultMessage: 'Search',
		description: 'The placeholder of the search box of a column of a column picker.',
	},
	count: {
		id: 'ui.columnPicker.count',
		defaultMessage: '{total, number}',
		description: 'The number of rows of a column, beside its heading, when there is no search.',
	},
	filteredCount: {
		id: 'ui.columnPicker.filteredCount',
		defaultMessage: '{visible, number} of {total, number}',
		description:
			'The number of rows that the search of a column finds, and the number of rows of the column, beside its heading.',
	},
	empty: {
		id: 'ui.columnPicker.empty',
		defaultMessage: 'No items',
		description: 'The text of a column that has no rows.',
	},
	noMatches: {
		id: 'ui.columnPicker.noMatches',
		defaultMessage: 'No results',
		description: 'The text of a column when its search finds no rows.',
	},
	prompt: {
		id: 'ui.columnPicker.prompt',
		defaultMessage: 'Select a row in the previous column.',
		description:
			'The text of a column before the user opens a row in the column before it. The open row gives the rows of this column.',
	},
	trail: {
		id: 'ui.columnPicker.trail',
		defaultMessage: 'Column path',
		description:
			'The accessible name of the breadcrumb trail of a narrow column picker. Each crumb is a column before the column on screen.',
	},
})
