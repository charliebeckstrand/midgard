import { getSlot } from './slot-queries'

/**
 * The legend switch of a chart series or a pie row.
 *
 * @param container - The subtree that holds the chart.
 * @param name - Text in the label of the switch.
 * @returns The first `chart-legend-item` button whose text holds `name`.
 * @throws When no legend switch holds `name`.
 */
export function legendItem(container: HTMLElement, name: string): HTMLButtonElement {
	const item = [
		...container.querySelectorAll<HTMLButtonElement>('button[data-slot="chart-legend-item"]'),
	].find((button) => button.textContent?.includes(name))

	if (!item) throw new Error(`expected the legend item ${name}`)

	return item
}

/**
 * The drawn box of each legend switch and of the `+N` chip in `container`, by
 * its label: its place in the legend and its width. A switch that the cut
 * hides draws no box, and has no entry.
 */
export function legendPlaces(container: HTMLElement): Map<string, string> {
	const legend = getSlot(container, 'chart-legend')

	const origin = legend.getBoundingClientRect()

	const places = new Map<string, string>()

	const controls = legend.querySelectorAll<HTMLElement>(
		'[data-slot="chart-legend-item"], [data-slot="chart-legend-more"]',
	)

	for (const control of controls) {
		if (control.getClientRects().length === 0) continue

		const box = control.getBoundingClientRect()

		const name = control.dataset.slot === 'chart-legend-more' ? '+N' : (control.textContent ?? '')

		places.set(
			name,
			[box.x - origin.x, box.y - origin.y, box.width].map((value) => value.toFixed(1)).join(' '),
		)
	}

	return places
}

/** The box of the side panel and of the plot in `container`, and the {@link legendPlaces}. */
export function sideLegendPlaces(container: HTMLElement) {
	const box = (slot: string) => {
		const rect = getSlot(container, slot).getBoundingClientRect()

		return [rect.x, rect.y, rect.width, rect.height].map((value) => value.toFixed(1)).join(' ')
	}

	return {
		panel: box('chart-legend-panel'),
		plot: box('chart-plot'),
		switches: Object.fromEntries(legendPlaces(container)),
	}
}

/**
 * The height of the content fit of the plot in `container` (the box of
 * `data-plot-step`), and the height of the side panel. The chart body gives
 * the panel its height. They are equal where the body takes the height of the
 * fit.
 */
export function plotFitHeights(container: HTMLElement) {
	const fit = container.querySelector<HTMLElement>('[data-plot-step]')

	if (!fit) throw new Error('expected the content fit of a plot with callouts')

	return {
		fit: fit.getBoundingClientRect().height.toFixed(2),
		panel: getSlot(container, 'chart-legend-panel').getBoundingClientRect().height.toFixed(2),
	}
}
