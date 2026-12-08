import { describe, expect, it } from 'vitest'
import { PieChart } from '../../../modules/chart/pie-chart'
import { attach, frames } from '../../helpers'
import { plotFitHeights, sideLegendPlaces } from '../../helpers/chart-legend'
import { hydrate, serverMarkup } from '../../helpers/hydrate'

/** The countries of a pie whose side legend fills one or two columns by the size of the chart. */
const COUNTRIES = [
	'Germany',
	'France',
	'Italy',
	'Spain',
	'Poland',
	'Sweden',
	'Norway',
	'Finland',
	'Denmark',
	'Austria',
	'Belgium',
	'Ireland',
]

/** A pie whose side legend lists each of the {@link COUNTRIES}. */
function countryPie(labels?: { callouts: true }) {
	return (
		<PieChart
			aria-label="Countries"
			data={COUNTRIES.map((country, index) => ({ country, share: 40 - index }))}
			series={[{ xKey: 'country', yKey: 'share' }]}
			legend="right"
			labels={labels}
		/>
	)
}

/**
 * On a coarse pointer, a gap puts the rows of the side legend of a pie 44 px
 * apart, so fewer rows fit the panel. The rules of the server read the same
 * pitch, and hydration moves no switch. A pie with callouts thus shows every
 * switch in one column only from a greater height, and its body keeps the
 * height of the fit of its plot. The fine half is in
 * `browser/chart-first-paint-tier.test.tsx`.
 */
describe('chart first paint side legend columns on a coarse pointer (real browser)', () => {
	it.for([384, 448, 512, 640, 900])(
		'places the side legend at %i px before and after hydration',
		async (width, { signal }) => {
			const container = attach(serverMarkup(countryPie()))

			container.style.width = `${width}px`

			await document.fonts.ready

			signal.throwIfAborted()

			const before = sideLegendPlaces(container)

			const { onRecoverableError } = hydrate(container, countryPie())

			await frames()

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(before).toEqual(sideLegendPlaces(container))
		},
	)

	it.for([590, 800, 1000])(
		'places the callouts side legend at %i px before and after hydration',
		async (width, { signal }) => {
			const chart = countryPie({ callouts: true })

			const container = attach(serverMarkup(chart))

			container.style.width = `${width}px`

			await document.fonts.ready

			signal.throwIfAborted()

			const before = sideLegendPlaces(container)

			const heights = plotFitHeights(container)

			hydrate(container, chart)

			await frames()

			expect(before).toEqual(sideLegendPlaces(container))

			expect(heights.fit).toBe(heights.panel)
		},
	)
})
