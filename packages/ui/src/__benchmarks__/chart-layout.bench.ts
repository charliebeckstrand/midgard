// @vitest-environment node

import { lineGeometry } from '../modules/chart/engine/chart-geometry/line'
import { thinMarksAt } from '../modules/chart/engine/chart-hit-test'
import {
	buildValueTicks,
	type CartesianLayoutInput,
	horizontalLayout,
	type LayoutFrame,
	thinned,
	type VisibleValues,
	verticalLayout,
} from '../modules/chart/engine/chart-layout'
import { bandScale, linearScale } from '../modules/chart/engine/chart-scale'
import { dateCategoryFormat, parseInstant, timeTicks } from '../modules/chart/engine/chart-time'
import { makeDatedTrend, makeTrend } from './browser/fixtures'
import { compareBenches } from './compare'

/**
 * The chart layer between the scales and the marks: axis layout, tick
 * formatting, date detection, and the pointer hit test. `chart-scale` and
 * `chart-geometry` bench the numbers going in and the paths coming out; this
 * one benches what decides where they go: the pass every mount and every
 * resize frame runs before a single mark is built, plus the scan every pointer
 * move runs after.
 *
 * Node env, no React and no jsdom, so an engine change reads as a core delta
 * the browser suite cannot separate from reconciliation and the DOM commit.
 * Data is the shared LCG fixture the browser suite draws.
 */

const WIDTH = 800

const HEIGHT = 450

/** The frame of each layout: the bench box, axes on. */
const FRAME: LayoutFrame = {
	width: WIDTH,
	height: HEIGHT,
	axes: true,
	policy: { tickTarget: 5, height: HEIGHT },
}

/** A layout input over `count` categories of `seriesCount` series. */
function layoutInput(count: number, seriesCount: number): CartesianLayoutInput {
	const { categories, values } = makeTrend(count, seriesCount)

	const visibleValues: VisibleValues[] = values.map((series, index) => ({
		values: series,
		axis: 'y',
		index,
	}))

	return {
		zeroBaseline: true,
		value: { domainValues: values.flat(), format: (value) => value.toFixed(0) },
		categories,
		bandKind: 'names',
		count,
		visibleValues,
	}
}

compareBenches('chart-layout · cartesian layout (every mount, every resize frame)', (bench) => {
	// The whole pre-mark pass: resolve the value scales against the frame height,
	// size the gutters from the tick labels, decide whether the band labels thin
	// or tilt, then place the plot rect and the snap points. It runs before any
	// geometry is built and again on every resize notification, so its cost sits
	// under every mount and every drag frame in the browser suite.
	for (const count of [100, 1_000, 10_000]) {
		const input = layoutInput(count, 1)

		bench(`${count.toLocaleString()} categories × 1 series · vertical`, () => {
			verticalLayout(input, FRAME)
		})

		bench(`${count.toLocaleString()} categories × 1 series · horizontal`, () => {
			horizontalLayout(input, FRAME)
		})
	}

	// A five-series chart pools every series into the domain and carries five
	// snap-point projections per category: the multi-series mount's real shape.
	const wide = layoutInput(1_000, 5)

	bench('1,000 categories × 5 series · vertical', () => {
		verticalLayout(wide, FRAME)
	})
})

compareBenches('chart-layout · thinned (band label fit)', (bench) => {
	// The category-label decimation the band axis runs whenever labels would
	// collide. It steps by the thinning stride, so it is O(labels) and flat in
	// the category count. The rows guard that it stays flat on a chart whose
	// axis can only ever show a few dozen labels.
	for (const count of [1_000, 10_000, 100_000]) {
		bench(`${count.toLocaleString()} categories → ~${Math.floor(WIDTH / 60)} labels`, () => {
			thinned(count, WIDTH, 60)
		})
	}
})

compareBenches('chart-layout · buildValueTicks (Intl format per tick)', (bench) => {
	// Cheap by tick count (five or six) but each label runs the caller's
	// formatter, and a chart resolves ticks for both value axes on every layout.
	const scale = linearScale({
		values: makeTrend(1_000, 1).values.flat(),
		range: [HEIGHT, 0],
		tickTarget: 5,
		zeroBaseline: true,
	})

	if (!scale) throw new Error('fixture yielded no domain')

	const plain = (value: number) => value.toFixed(0)

	const intl = new Intl.NumberFormat('en-US', { notation: 'compact' })

	// Hoisted like `plain`: a closure rebuilt per iteration on one bar only would
	// tilt the pair it is meant to compare.
	const compact = (value: number) => intl.format(value)

	bench('toFixed formatter', () => {
		buildValueTicks(scale, plain)
	})

	bench('Intl.NumberFormat formatter', () => {
		buildValueTicks(scale, compact)
	})
})

compareBenches('chart-time · dateCategoryFormat (the are-these-dates probe)', (bench) => {
	// Runs once per mount over every category. The non-date axis is the common
	// case and exits on its first value; the all-dates axis parses every one.
	// The gap between them is what the early exit saves, and the all-dates bar
	// is what a date-keyed chart still pays, unmeasured until now.
	const labels = makeTrend(10_000, 1).categories

	// The same ISO categories the browser dated-mount scenario draws, so the
	// core number and the end-to-end number describe one workload.
	const dates = makeDatedTrend(10_000, 1).categories

	for (const count of [1_000, 10_000]) {
		const nonDates = labels.slice(0, count)

		const allDates = dates.slice(0, count)

		bench(`${count.toLocaleString()} categories · non-dates (exits on the first)`, () => {
			dateCategoryFormat(nonDates)
		})

		bench(`${count.toLocaleString()} categories · all dates (parses every one)`, () => {
			dateCategoryFormat(allDates)
		})

		// What the probe answering "yes" commits the mount to. `resolveCategories`
		// labels every row through the resolved formatter, and each call parses the
		// value again and formats it through `Intl`: the axis then thins to a dozen
		// labels, but the gutter estimate measures all of them, so the whole array
		// is built. The probe above is the smaller half of a date axis's cost.
		const format = dateCategoryFormat(allDates)

		if (!format) throw new Error('fixture did not read as dates')

		bench(`${count.toLocaleString()} categories · label every row (Intl per row)`, () => {
			allDates.map(format)
		})
	}
})

compareBenches('chart-time · parseInstant (per value)', (bench) => {
	// The single-value parse behind the probe and the time axis, over the shapes
	// it must tell apart: an epoch number, an ISO string, a Date, and a label
	// that is not a date at all.
	const samples: unknown[] = [
		1_704_067_200_000,
		'2024-01-05T00:00:00.000Z',
		'2024-01-05',
		new Date(2024, 0, 5),
		'P00042',
	]

	bench('mixed value shapes · 5 per iter', () => {
		for (const value of samples) parseInstant(value)
	})
})

compareBenches('chart-time · timeTicks (calendar boundaries on a band axis)', (bench) => {
	// Walks the chosen calendar interval from the first instant to the last,
	// formatting each boundary through `Intl.DateTimeFormat` and interpolating
	// its position between band centers. Resolved once per layout on a
	// date-keyed chart, over the whole row set.
	for (const count of [365, 10_000]) {
		const times = Array.from({ length: count }, (_, index) =>
			new Date(2024, 0, 1 + index).getTime(),
		)

		const band = bandScale({ count, range: [0, WIDTH] })

		bench(`${count.toLocaleString()} rows · daily instants`, () => {
			timeTicks({ times, band, tickTarget: 6, axisLength: WIDTH, locale: 'en-US' })
		})
	}

	// Newest-first rows, as a table sorted by date descending gives them. Only
	// this order makes the anchors need a sort into time order.
	const count = 10_000

	const newestFirst = Array.from({ length: count }, (_, index) =>
		new Date(2024, 0, count - index).getTime(),
	)

	const band = bandScale({ count, range: [0, WIDTH] })

	bench('10,000 rows · daily instants, newest first', () => {
		timeTicks({ times: newestFirst, band, tickTarget: 6, axisLength: WIDTH, locale: 'en-US' })
	})
})

compareBenches('chart-hit-test · thinMarksAt (every pointer move)', (bench) => {
	// The scan a line chart runs per `pointermove`: squared point-to-segment
	// distance over every series' every run. The browser hover sweep times it
	// end to end through React; this is the scan alone, where an algorithmic
	// change (a spatial index, an x-bucketed skip) would show first.
	for (const [count, seriesCount] of [
		[1_000, 1],
		[10_000, 1],
		[1_000, 5],
	] as const) {
		const { values } = makeTrend(count, seriesCount)

		const scale = linearScale({
			values: values.flat(),
			range: [HEIGHT, 0],
			tickTarget: 5,
			zeroBaseline: true,
		})

		if (!scale) throw new Error('fixture yielded no domain')

		const band = bandScale({ count, range: [0, WIDTH] })

		const xs = Array.from({ length: count }, (_, index) => band.center(index))

		const seriesRuns = values.map((series) =>
			lineGeometry(series, xs, scale.map, HEIGHT, 'linear').trace(),
		)

		const label = `${count.toLocaleString()} pts × ${seriesCount} series`

		// A point on the first line at mid-plot, so the pointer is in reach.
		const mid = Math.floor(count / 2)

		const onLine = [xs[mid] as number, scale.map(values[0]?.[mid] as number)] as const

		// On the first line: the scan resolves a hit. Each line is one run, so the
		// scan walks the whole trace on a hit too.
		bench(`${label} · hit`, () => {
			thinMarksAt(seriesRuns, [], onLine[0], onLine[1])
		})

		// Off every line: no candidate beats the tolerance. The scan pays the same
		// full length as a hit, and this is the case that a pointer in the empty
		// upper corner of the plot hits. Only a spatial index or an x-bucketed skip
		// would make the two rows differ.
		bench(`${label} · miss`, () => {
			thinMarksAt(seriesRuns, [], WIDTH / 2, -500)
		})
	}
})
