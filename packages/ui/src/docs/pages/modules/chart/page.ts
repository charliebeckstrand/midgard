import type { PageSource } from '../../../plugin/page-source.ts'
import { legendPlacements, selectionColors } from './data.ts'

export default {
	box: 'ratio',
	tabs: [
		'Bar',
		'Line',
		'Area',
		'Pie',
		'Donut',
		'Seat',
		'Combo',
		'Scatter',
		'Bubble',
		'Heatmap',
		'Choropleth',
	],
	playground: { omit: ['animate'] },
	examples: [
		'negative-values',
		'reference-lines',
		'track',
		'callouts',
		'cells',
		'values-in-bars',
		'axis-priority',
		{
			file: 'legend-placement',
			controls: { placement: { label: 'Legend', start: 'right', options: legendPlacements } },
		},
		'animated',
		'tooltip-trigger',
		'title-and-subtitle',
		'select-a-category',
		{
			file: 'select-a-range',
			controls: { color: { label: 'Color', start: 'blue', options: selectionColors } },
		},
		'context-menu-items',
	],
} satisfies PageSource
