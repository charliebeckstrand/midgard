/**
 * Zu legend: the look of a legend entry that the chart and map modules share.
 * Each module draws its entries in the `LegendSwitch` of `plot`, so the two
 * modules hold one look for an entry that is toggled off.
 *
 * Layer: kiso · Concern: legend
 */

export const legend = {
	/**
	 * The look of a legend entry that is toggled off. Each part is inside its
	 * entry. While the entry is off, a switch has `aria-pressed="false"`, and an
	 * entry with no switch has `data-off`. Thus each part reads the state of its
	 * entry, and the look cannot disagree with the state. The label strikes
	 * through, and the swatch dims. The label and a readout or a description keep their ink, which
	 * clears the WCAG text floor, where a dimmed ink does not.
	 */
	off: {
		label: 'in-[[aria-pressed=false],[data-off]]:line-through',
		key: 'in-[[aria-pressed=false],[data-off]]:opacity-40',
	},
} as const
