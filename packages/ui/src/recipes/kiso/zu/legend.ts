/**
 * Zu legend: the look of a legend entry that the chart and map modules share.
 * Each module draws its entries in the `LegendSwitch` of `plot`, so the two
 * modules hold one look for an entry that is toggled off.
 *
 * Layer: kiso · Concern: legend
 */

export const legend = {
	/**
	 * The look of a legend entry that is toggled off. Each part is inside the
	 * switch of its entry, and the switch has `aria-pressed="false"` while the
	 * entry is off. Thus each part reads the state of its switch, and the look
	 * cannot disagree with the state. The label strikes through and dims, a
	 * readout or a description dims, and a key dims more.
	 */
	off: {
		label: ['in-[[aria-pressed=false]]:line-through', 'in-[[aria-pressed=false]]:opacity-60'],
		detail: 'in-[[aria-pressed=false]]:opacity-60',
		key: 'in-[[aria-pressed=false]]:opacity-40',
	},
} as const
