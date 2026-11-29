// @vitest-environment node

import { MARKER_RADIUS } from '../modules/chart/engine/chart-constants'
import { stackedAreas } from '../modules/chart/engine/chart-geometry/area'
import { barMarks, stackedBarMarks } from '../modules/chart/engine/chart-geometry/bar'
import { lineGeometry } from '../modules/chart/engine/chart-geometry/line'
import {
	scatterData,
	scatterDiscLayers,
	scatterMarks,
} from '../modules/chart/engine/chart-geometry/scatter'
import { seriesDataKey } from '../modules/chart/engine/chart-motion'
import { bandScale, linearScale } from '../modules/chart/engine/chart-scale'
import { makePoints, makeTrend } from './browser/fixtures'
import { compareBenches } from './compare'

// The chart mark builders project a series' numbers into SVG path `d` strings
// and hit-test geometry: the work every mount and every update frame pays,
// entirely off the DOM. This suite benches them directly in a node env (no
// React, no jsdom), so an engine optimization (structure-of-arrays points,
// single-buffer path synthesis, cached coordinate formatting) reads as a core
// delta the browser suite can't isolate from React reconciliation and the DOM
// commit. Data is the shared LCG fixture the browser suite draws, so these
// numbers sit directly under the end-to-end scenarios one rung up.

const WIDTH = 800

const HEIGHT = 450

/** The zero-baseline value scale over every series' pooled numbers, plus the band's category xs. */
function cartesian(values: number[][]) {
	const count = values[0]?.length ?? 0

	const scale = linearScale({
		values: values.flat(),
		range: [HEIGHT, 0],
		tickTarget: 5,
		zeroBaseline: true,
	})

	if (!scale) throw new Error('fixture yielded no domain')

	const band = bandScale({ count, range: [0, WIDTH] })

	const xs = Array.from({ length: count }, (_, index) => band.center(index))

	return { scale, band, xs, baseline: HEIGHT }
}

compareBenches('chart-geometry · lineGeometry', (bench) => {
	for (const count of [1_000, 10_000]) {
		const { values } = makeTrend(count, 1)

		const series = values[0] as number[]

		const { scale, xs, baseline } = cartesian(values)

		bench(`${count.toLocaleString()} pts · linear`, () => {
			lineGeometry(series, xs, scale.map, baseline, 'linear')
		})

		bench(`${count.toLocaleString()} pts · smooth`, () => {
			lineGeometry(series, xs, scale.map, baseline, 'smooth')
		})

		// A null in every hundred points splits the line into runs. Each run is as
		// dense as the whole line, so it decimates the same way.
		const gappy = series.map((value, index) => (index % 100 === 99 ? null : value))

		bench(`${count.toLocaleString()} pts · linear · gaps`, () => {
			lineGeometry(gappy, xs, scale.map, baseline, 'linear')
		})
	}
})

compareBenches('chart-geometry · stackedAreas', (bench) => {
	for (const count of [1_000, 10_000]) {
		const { values } = makeTrend(count, 3)

		const { scale, xs } = cartesian([
			values.reduce((sum, row) => sum.map((value, i) => value + (row[i] ?? 0))),
		])

		bench(`${count.toLocaleString()} × 3 series`, () => {
			stackedAreas(values, xs, scale.map)
		})
	}
})

compareBenches('chart-motion · seriesDataKey', (bench) => {
	for (const count of [1_000, 10_000]) {
		const { values } = makeTrend(count, 3)

		bench(`${count.toLocaleString()} × 3 series`, () => {
			seriesDataKey(values)
		})
	}
})

compareBenches('chart-geometry · barMarks', (bench) => {
	for (const count of [500, 1_000]) {
		const { values } = makeTrend(count, 2)

		const { scale, band, baseline } = cartesian(values)

		bench(`${count.toLocaleString()} × 2 series · grouped`, () => {
			barMarks(values, band, (value) => scale.map(value), baseline, 'vertical')
		})

		bench(`${count.toLocaleString()} × 2 series · stacked`, () => {
			stackedBarMarks(values, band, scale.map, 'vertical')
		})
	}
})

compareBenches('chart-geometry · scatter project + disc path', (bench) => {
	for (const count of [1_000, 10_000]) {
		const { rows } = makePoints(count)

		const points = scatterData(rows, { xKey: 'x', yKey: 'y' })

		const xScale = linearScale({
			values: points.map((point) => point.x),
			range: [0, WIDTH],
			tickTarget: 6,
		})

		const yScale = linearScale({
			values: points.map((point) => point.y),
			range: [HEIGHT, 0],
			tickTarget: 5,
		})

		if (!xScale || !yScale) throw new Error('fixture yielded no domain')

		const radius = () => MARKER_RADIUS

		const marks = [scatterMarks(points, xScale.map, yScale.map, radius)]

		bench(`${count.toLocaleString()} pts · project marks`, () => {
			scatterMarks(points, xScale.map, yScale.map, radius)
		})

		bench(`${count.toLocaleString()} pts · disc layers`, () => {
			scatterDiscLayers(marks[0] as ReturnType<typeof scatterMarks>, MARKER_RADIUS)
		})
	}
})
