/**
 * The messages of the chart chrome: the menu and its actions, the data dialog,
 * the fullscreen dialog, and the legend.
 */

import { defineMessages } from '../../../primitives/intl/intl-messages'
import type { IntlShape, MessageSet } from '../../../primitives/intl/types'

// The values of each chart message, by key.
type ChartValues = {
	chart: Record<never, never>
	menu: { title: string }
	untitledMenu: Record<never, never>
	viewData: Record<never, never>
	viewDataFor: { title: string }
	data: Record<never, never>
	fullscreen: Record<never, never>
	downloadPng: Record<never, never>
	downloadJpg: Record<never, never>
	downloadCsv: Record<never, never>
	copyData: Record<never, never>
	previousEntries: Record<never, never>
	nextEntries: Record<never, never>
	entriesPage: { page: number; count: number }
	showMore: { count: number }
	moreEntries: Record<never, never>
	series: Record<never, never>
	references: Record<never, never>
	range: { first: string; last: string; count: number }
}

/**
 * The messages of the chart chrome, by key.
 *
 * @internal
 */
export const chartMessages: MessageSet<ChartValues> = defineMessages<ChartValues>({
	chart: {
		id: 'ui.chart.chart',
		defaultMessage: 'Chart',
		description: 'The title of the fullscreen dialog of a chart that has no title and no label.',
	},
	menu: {
		id: 'ui.chart.menu',
		defaultMessage: '{title} menu',
		description: 'The name of the menu of a chart. The title is the title of the chart.',
	},
	untitledMenu: {
		id: 'ui.chart.untitledMenu',
		defaultMessage: 'Chart menu',
		description: 'The name of the menu of a chart that has no title.',
	},
	viewData: {
		id: 'ui.chart.viewData',
		defaultMessage: 'View data',
		description: 'The action that opens a dialog with the values of a chart as a table.',
	},
	viewDataFor: {
		id: 'ui.chart.viewDataFor',
		defaultMessage: 'View data for {title}',
		description:
			'The name of the button that opens a dialog with the values of a chart as a table. The title is the title of the chart.',
	},
	data: {
		id: 'ui.chart.data',
		defaultMessage: 'Chart data',
		description: 'The title of the dialog with the values of a chart that has no title.',
	},
	fullscreen: {
		id: 'ui.chart.fullscreen',
		defaultMessage: 'Fullscreen',
		description: 'The action that opens a chart in a large dialog.',
	},
	downloadPng: {
		id: 'ui.chart.downloadPng',
		defaultMessage: 'Download PNG',
		description: 'The action that downloads a chart as a PNG image.',
	},
	downloadJpg: {
		id: 'ui.chart.downloadJpg',
		defaultMessage: 'Download JPG',
		description: 'The action that downloads a chart as a JPG image.',
	},
	downloadCsv: {
		id: 'ui.chart.downloadCsv',
		defaultMessage: 'Download CSV',
		description: 'The action that downloads the values of a chart as a CSV file.',
	},
	copyData: {
		id: 'ui.chart.copyData',
		defaultMessage: 'Copy data',
		description: 'The action that copies the values of a chart to the clipboard.',
	},
	previousEntries: {
		id: 'ui.chart.previousEntries',
		defaultMessage: 'Previous legend entries',
		description: 'The name of the button that shows the page of legend entries before.',
	},
	nextEntries: {
		id: 'ui.chart.nextEntries',
		defaultMessage: 'Next legend entries',
		description: 'The name of the button that shows the page of legend entries after.',
	},
	entriesPage: {
		id: 'ui.chart.entriesPage',
		defaultMessage: 'Page {page, number} of {count, number}',
		description:
			'The text for a screen reader between the page buttons of a legend, such as "Page 2 of 3". The screen shows "2 / 3".',
	},
	range: {
		id: 'ui.chart.range',
		defaultMessage:
			'{count, plural, one {{first}, # selected} other {{first} to {last}, # selected}}',
		description:
			'The text that a screen reader speaks for the range of categories that the keyboard draws on a chart, such as "March to June, 4 selected". The count is the number of the categories.',
	},
	showMore: {
		id: 'ui.chart.showMore',
		defaultMessage: 'Show {count, number} more',
		description:
			'The name of the button that shows the legend entries that do not fit. The count is the number of those entries.',
	},
	moreEntries: {
		id: 'ui.chart.moreEntries',
		defaultMessage: 'More legend entries',
		description: 'The name of the panel with the legend entries that do not fit.',
	},
	series: {
		id: 'ui.chart.series',
		defaultMessage: 'Series',
		description:
			'The heading of the part of a chart legend that names the data series, such as Revenue and Costs.',
	},
	references: {
		id: 'ui.chart.references',
		defaultMessage: 'References',
		description:
			'The heading of the part of a chart legend that names the reference lines, such as a target or a release date.',
	},
})

/**
 * The name of the menu of a chart, such as "Revenue menu", or "Chart menu" for
 * a chart with no title. The right-click menu and the menu button share it,
 * because the two hold the same entries.
 *
 * @internal
 */
export function chartMenuName(intl: IntlShape, title: string | undefined): string {
	return title
		? intl.formatMessage(chartMessages.menu, { title })
		: intl.formatMessage(chartMessages.untitledMenu)
}
