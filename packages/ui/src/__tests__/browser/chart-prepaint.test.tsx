/**
 * The prepaint of a cartesian chart against its measured drawing, in a real
 * browser. The server markup paints the prepaint at the width of its box. The
 * hydration measures the box and draws the measured SVG in its place. The two
 * screenshots must match, but for the antialiasing of the edges.
 */

import type { ReactElement } from 'react'
import { describe, expect, it } from 'vitest'
import { AreaChart } from '../../modules/chart/area-chart'
import { BarChart } from '../../modules/chart/bar-chart'
import { ComboChart } from '../../modules/chart/combo-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { attach, frames, getSlot } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'
import { screenshotPixels } from './helpers/screenshot-pixels'

const DATA = [
	{ m: 'Jan', a: 420, b: 210 },
	{ m: 'Feb', a: 380, b: 260 },
	{ m: 'Mar', a: 510, b: 300 },
	{ m: 'Apr', a: 620, b: 280 },
	{ m: 'May', a: 580, b: 340 },
	{ m: 'Jun', a: 710, b: 390 },
	{ m: 'Jul', a: 760, b: 420 },
	{ m: 'Aug', a: 690, b: 410 },
	{ m: 'Sep', a: 640, b: 380 },
	{ m: 'Oct', a: 720, b: 450 },
	{ m: 'Nov', a: 810, b: 470 },
	{ m: 'Dec', a: 900, b: 520 },
]

/**
 * The widths of the cases. The measure rounds the box to whole px, and the
 * prepaint reads the box as it is. Thus each width gives a box of whole px at
 * the default ratio, and the two drawings read one size. The first width is in
 * the spark tier.
 */
const WIDTHS = [208, 320, 480, 640, 960]

/** The difference, in a channel, that marks a pixel as changed: more than antialiasing. */
const CHANNEL_TOLERANCE = 48

/** The share of the inked pixels that can change: the edges that the two engines antialias apart. */
const CHANGED_SHARE = 0.02

/**
 * The share by which the count of faint gray pixels can change. The gridlines
 * are faint gray, so the threshold of the change of a pixel does not see them.
 */
const FAINT_SHARE = 0.1

/** The count of faint gray pixels that can change in any case: a few antialiased edges, far less than one gridline. */
const FAINT_FLOOR = 20

const FIRST = { xKey: 'm' as const, yKey: 'a' as const, yName: 'A' }

const SECOND = { xKey: 'm' as const, yKey: 'b' as const, yName: 'B' }

const SERIES = [FIRST, SECOND]

const CHARTS: Record<string, ReactElement> = {
	bar: <BarChart aria-label="Bars" title="Bars" data={DATA} series={SERIES} />,
	stacked: <BarChart aria-label="Stacked" data={DATA} series={SERIES} stacked />,
	horizontal: (
		<BarChart aria-label="Horizontal" data={DATA} series={SERIES} orientation="horizontal" />
	),
	'horizontal stacked': (
		<BarChart
			aria-label="Horizontal stacked"
			data={DATA}
			series={SERIES}
			orientation="horizontal"
			stacked
		/>
	),
	line: <LineChart aria-label="Lines" data={DATA} series={SERIES} points />,
	area: <AreaChart aria-label="Areas" data={DATA} series={SERIES} stacked />,
	combo: (
		<ComboChart
			aria-label="Combo"
			data={DATA}
			series={[
				{ ...FIRST, type: 'bar' as const },
				{ ...SECOND, type: 'line' as const },
			]}
		/>
	),
	// The hydration mounts the marks at rest, as the prepaint drew them, with no
	// reveal. Each dot keeps its radius at rest.
	animated: (
		<ComboChart
			aria-label="Animated"
			data={DATA}
			series={[
				{ ...FIRST, type: 'bar' as const },
				{ ...SECOND, type: 'line' as const },
			]}
			points
			animate
		/>
	),
}

/** A filled line chart. */
const FILLED = <LineChart aria-label="Filled" data={DATA} series={SERIES} fill />

/** A line chart with a callout on one category. */
const CALLOUT = (
	<LineChart
		aria-label="Callout"
		data={DATA}
		series={SERIES}
		reference={[{ category: 'Jun', mark: 'callout', label: 'Peak' }]}
	/>
)

/**
 * The text of the plot: the value rules with standing labels, a callout, the
 * bar values, and the point labels. Each draws in the
 * server markup, and the measure draws it in the same place.
 */
const TEXT: Record<string, ReactElement> = {
	'bar values': (
		<BarChart
			aria-label="Bar values"
			data={DATA.slice(0, 4)}
			series={[FIRST]}
			labels={{ values: true }}
		/>
	),
	'horizontal bar values': (
		<BarChart
			aria-label="Horizontal bar values"
			data={DATA.slice(0, 4)}
			series={[FIRST]}
			orientation="horizontal"
			labels={{ values: true }}
		/>
	),
	'stacked callout': (
		<BarChart
			aria-label="Stacked callout"
			data={DATA}
			series={SERIES}
			stacked
			reference={[{ category: 'Dec', mark: 'callout', label: 'Peak' }]}
		/>
	),
	references: (
		<LineChart
			aria-label="References"
			data={DATA}
			series={SERIES}
			labels={{ references: true }}
			reference={[
				{ value: 600, label: 'Target' },
				{ value: 300, dashed: false },
			]}
		/>
	),
	'point labels': (
		<AreaChart
			aria-label="Point labels"
			data={DATA}
			series={[FIRST]}
			labels={{ endpoints: true, extremes: true }}
		/>
	),
	// The hydration mounts the text at rest, as the prepaint drew it, with no
	// fade.
	'animated text': (
		<LineChart
			aria-label="Animated text"
			data={DATA}
			series={[FIRST]}
			labels={{ references: true, endpoints: true }}
			reference={[
				{ value: 600, label: 'Target' },
				{ category: 'Dec', mark: 'callout', label: 'Peak' },
			]}
			animate
		/>
	),
	callouts: (
		<ComboChart
			aria-label="Callouts"
			data={DATA}
			series={[
				{ ...FIRST, type: 'bar' as const },
				{ ...SECOND, type: 'line' as const },
			]}
			reference={[
				{ category: 'Dec', mark: 'callout', label: 'Peak' },
				{ value: 200, label: 'Floor' },
			]}
		/>
	),
}

/** The channel at `index` of `data`, or 0 past its end. */
function channel(data: Uint8ClampedArray, index: number): number {
	return data[index] ?? 0
}

/** Whether the pixel at `index` of `data` holds ink: a channel below near-white. */
function inked(data: Uint8ClampedArray, index: number): boolean {
	return [0, 1, 2].some((offset) => channel(data, index + offset) < 240)
}

/**
 * The most that the channels of a gray pixel can differ. The zinc of the
 * gridlines and of the text differs by less. A faint blend of the blue series
 * fill and white differs by more, so the edge of a bar that one engine
 * antialiases and the other does not is not gray.
 */
const GRAY_SPREAD = 10

/** The count of the faint gray pixels: the gridlines and the antialiasing of the text. */
function faintCount(image: ImageData): number {
	let count = 0

	for (let i = 0; i < image.data.length; i += 4) {
		const rgb = [0, 1, 2].map((offset) => channel(image.data, i + offset))

		const low = Math.min(...rgb)

		if (low >= 190 && low < 245 && Math.max(...rgb) - low < GRAY_SPREAD) count++
	}

	return count
}

/** The share of the inked pixels that change by more than {@link CHANNEL_TOLERANCE} in a channel. */
function difference(a: ImageData, b: ImageData): number {
	if (a.width !== b.width || a.height !== b.height) return 1

	let ink = 0

	let changed = 0

	for (let i = 0; i < a.data.length; i += 4) {
		if (!inked(a.data, i) && !inked(b.data, i)) continue

		ink++

		const delta = Math.max(
			...[0, 1, 2].map((offset) =>
				Math.abs(channel(a.data, i + offset) - channel(b.data, i + offset)),
			),
		)

		if (delta > CHANNEL_TOLERANCE) changed++
	}

	return ink === 0 ? 0 : changed / ink
}

describe('chart prepaint (real browser)', () => {
	it.for([
		...Object.entries(CHARTS).flatMap(([name, chart]) =>
			WIDTHS.map((width) => ({ name, chart, width })),
		),
		// The spark tier draws no callout, so its layout keeps no room for one. The
		// wider boxes draw the badge (`TEXT`).
		{ name: 'callout', chart: CALLOUT, width: WIDTHS[0] ?? 0 },
		// The wash of a filled line closes on the floor of the plot. Without the
		// axis chrome, a pad keeps the floor off the value range, and the spark
		// tier waits for the measure.
		...WIDTHS.slice(1).map((width) => ({ name: 'filled', chart: FILLED, width })),
		...Object.entries(TEXT).flatMap(([name, chart]) =>
			WIDTHS.map((width) => ({ name, chart, width })),
		),
	])(
		'draws the $name chart at $width px as the measure does',
		async ({ chart, width }, { signal }) => {
			const container = attach(serverMarkup(chart))

			container.style.width = `${width}px`

			const plot = getSlot(container, 'chart-plot')

			expect(plot.querySelector('[data-slot=chart-prepaint]')).not.toBeNull()

			await frames()

			const before = await screenshotPixels(plot)

			signal.throwIfAborted()

			const { onRecoverableError } = hydrate(container, chart)

			await frames()

			expect(onRecoverableError).not.toHaveBeenCalled()

			// The measured drawing replaces the prepaint.
			expect(plot.querySelector('[data-slot=chart-prepaint]')).toBeNull()

			const after = await screenshotPixels(plot)

			expect(difference(before, after)).toBeLessThan(CHANGED_SHARE)

			expect(faintCount(before)).toBeNear(
				faintCount(after),
				Math.max(faintCount(after) * FAINT_SHARE, FAINT_FLOOR),
			)
		},
	)
})
