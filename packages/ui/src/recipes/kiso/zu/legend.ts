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
	 * cannot disagree with the state. A key with no switch has `data-off` in its
	 * place. The label strikes through, and the key
	 * dims. The label and a readout or a description keep their ink, which
	 * clears the WCAG text floor, where a dimmed ink does not.
	 */
	off: {
		label: 'in-[[aria-pressed=false],[data-off]]:line-through',
		key: 'in-[[aria-pressed=false],[data-off]]:opacity-40',
	},
} as const
