import { defineMessages } from '../primitives/intl/intl-messages'

/**
 * The messages that the chart and the map share: the name of the legend and
 * the name of the color scale bar.
 *
 * @internal
 */
export const plotMessages = defineMessages({
	legend: {
		id: 'ui.plot.legend',
		defaultMessage: 'Legend',
		description:
			'The name of the legend of a chart or a map, which names the series or the categories by their colors.',
	},
	value: {
		id: 'ui.plot.value',
		defaultMessage: 'Value',
		description: 'The name of the color scale bar of a chart or a map that has no name of its own.',
	},
})
