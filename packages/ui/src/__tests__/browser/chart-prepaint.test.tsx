/**
 * The prepaint of a chart against its measured drawing, in a real browser.
 * The server markup paints the prepaint at the width of its box. The hydration
 * measures the box and draws the measured SVG in its place. The two
 * screenshots must match, but for the antialiasing of the edges.
 */

import type { ReactElement } from 'react'
import { describe, expect, inject, it } from 'vitest'
import { AreaChart } from '../../modules/chart/area-chart'
import { BarChart } from '../../modules/chart/bar-chart'
import { BubbleChart } from '../../modules/chart/bubble-chart'
import { ComboChart } from '../../modules/chart/combo-chart'
import { DonutChart } from '../../modules/chart/donut-chart'
import type { HeatmapChartSeries } from '../../modules/chart/heatmap-chart'
import { HeatmapChart } from '../../modules/chart/heatmap-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { PieChart } from '../../modules/chart/pie-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { SeatChart } from '../../modules/chart/seat-chart'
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
 * The widths of the cases. Each width gives a box of whole px at the default
 * ratio. A box of part pixels has its own cases. The first width is in the
 * spark tier.
 */
const WIDTHS = [208, 320, 480, 640, 960]

/** The difference, in a channel, that marks a pixel as changed: more than antialiasing. */
const CHANNEL_TOLERANCE = 48

/** The share of the inked pixels that can change: the edges that the two engines antialias apart. */
const CHANGED_SHARE = 0.02

/**
 * The share of the inked pixels of a pie that can change. Only the edges of
 * its slices antialias apart: a callout draws its leader and its label where
 * the measure draws them. The tiles of
 * a texture are in px from the same origin in the two drawings. A gap that is
 * wrong along the radius of a slice changes more.
 */
const SECTOR_CHANGED_SHARE = 0.006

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

/** The shares of a pie, with a sliver that the pie narrows at a small size. */
const SHARES = [
	{ name: 'Rent', value: 40 },
	{ name: 'Food', value: 25 },
	{ name: 'Travel', value: 20 },
	{ name: 'Books', value: 13 },
	{ name: 'Gifts', value: 2 },
]

/** Thin equal slices of a pie. */
const THIN = Array.from({ length: 120 }, (_, index) => ({ name: `${index}`, value: 1 }))

/** A slice of almost the whole pie, beside a sliver. */
const DOMINANT = [
	{ name: 'Most', value: 995 },
	{ name: 'Rest', value: 5 },
]

/** A slice of three quarters of the pie. */
const WIDE = [
	{ name: 'Most', value: 75 },
	{ name: 'Rest', value: 25 },
]

const SLICES: [{ xKey: 'name'; yKey: 'value' }] = [{ xKey: 'name', yKey: 'value' }]

const CALLOUTS = { callouts: true }

/** A pie with a slice of more than half of it. */
const WIDE_PIE = <PieChart aria-label="Wide" data={WIDE} series={SLICES} />

/** A donut with a slice of more than half of it. */
const WIDE_DONUT = <DonutChart aria-label="Wide" data={WIDE} series={SLICES} />

/** Grouped bars of two series. */
const BARS = <BarChart aria-label="Bars" title="Bars" data={DATA} series={SERIES} />

const CHARTS: Record<string, ReactElement> = {
	bar: BARS,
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
	// The track under the bars: the hatch, and the empty cells under cell bars.
	track: <BarChart aria-label="Track" data={DATA} series={SERIES} track />,
	'horizontal track': (
		<BarChart aria-label="Track" data={DATA} series={SERIES} orientation="horizontal" track />
	),
	cells: <BarChart aria-label="Cells" data={DATA} series={SERIES} cells track />,
	'stacked cells': <BarChart aria-label="Cells" data={DATA} series={SERIES} stacked cells />,
	'horizontal cells': (
		<BarChart
			aria-label="Cells"
			data={DATA}
			series={[FIRST]}
			orientation="horizontal"
			cells
			track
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

/** The pies and the donut. */
const SECTORS: Record<string, ReactElement> = {
	pie: <PieChart aria-label="Pie" data={SHARES} series={SLICES} />,
	// The ring draws before the measure. Content in the hole shows only after it
	// (`chart-hole-fit.test.tsx`), so this case has none.
	donut: <DonutChart aria-label="Donut" data={SHARES} series={SLICES} />,
	// The slices out of the selection recede before the measure too.
	selected: (
		<PieChart aria-label="Selected" data={SHARES} series={SLICES} selectedCategories={['Food']} />
	),
	// The hydration mounts the slices at rest, as the prepaint drew them, with no
	// sweep.
	animated: <PieChart aria-label="Animated" data={SHARES} series={SLICES} animate />,
	// The tiles of a texture keep their size in px, and start where the measured
	// tiles start.
	texture: <PieChart aria-label="Texture" data={SHARES} series={SLICES} texture />,
	'texture donut': <DonutChart aria-label="Texture" data={SHARES} series={SLICES} texture />,
	// A side legend makes the plot a square next to the legend, and the CSS gives
	// the square its size before the measure.
	'side legend': (
		<DonutChart aria-label="Side legend" data={SHARES} series={SLICES} legend="right" />
	),
	// The fit of the callouts reads the widths of their text, so the prepaint fits
	// the circle, the leaders, and the labels at each width. Below 512 px the
	// callouts drop, and the bare pie fills the box.
	callouts: <PieChart aria-label="Callouts" data={SHARES} series={SLICES} labels={CALLOUTS} />,
	// The drawing is physical in a right-to-left page, as the measured drawing is.
	'callouts rtl': (
		<div dir="rtl">
			<PieChart aria-label="Callouts" data={SHARES} series={SLICES} labels={CALLOUTS} />
		</div>
	),
	'callout texture donut': (
		<DonutChart
			aria-label="Callout texture"
			data={SHARES}
			series={SLICES}
			labels={CALLOUTS}
			texture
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
		references={[{ category: 'Jun', mark: 'callout', label: 'Peak' }]}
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
	// A stacked value sits inside its segment, so the thick bars give it room.
	'stacked values': (
		<BarChart
			aria-label="Stacked values"
			data={DATA.slice(0, 4)}
			series={SERIES}
			stacked
			thick
			labels={{ values: true }}
		/>
	),
	'horizontal stacked values': (
		<BarChart
			aria-label="Horizontal stacked values"
			data={DATA.slice(0, 4)}
			series={SERIES}
			orientation="horizontal"
			stacked
			labels={{ values: true }}
		/>
	),
	'stacked callout': (
		<BarChart
			aria-label="Stacked callout"
			data={DATA}
			series={SERIES}
			stacked
			references={[{ category: 'Dec', mark: 'callout', label: 'Peak' }]}
		/>
	),
	// A callout of grouped cell bars keeps off the last lit cell, not the exact value.
	'cell callout': (
		<BarChart
			aria-label="Cell callout"
			data={DATA}
			series={[FIRST]}
			cells
			references={[{ category: 'Dec', mark: 'callout', label: 'Peak' }]}
		/>
	),
	references: (
		<LineChart
			aria-label="References"
			data={DATA}
			series={SERIES}
			labels={{ references: true }}
			references={[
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
	// A rule through the point markers breaks around each marker that it meets.
	'references on points': (
		<LineChart
			aria-label="References on points"
			data={DATA}
			series={SERIES}
			points
			labels={{ references: true }}
			references={[{ value: 640, label: 'Target' }]}
		/>
	),
	// The label of a category rule keeps the room under each line that it meets.
	'category label': (
		<LineChart
			aria-label="Category label"
			data={DATA}
			series={SERIES}
			points
			references={[{ category: 'Dec', label: 'Launch' }]}
		/>
	),
	// The text of the animated case at rest: it tells the layout of the text from its motion.
	'still text': (
		<LineChart
			aria-label="Still text"
			data={DATA}
			series={[FIRST]}
			labels={{ references: true, endpoints: true }}
			references={[
				{ value: 600, label: 'Target' },
				{ category: 'Dec', mark: 'callout', label: 'Peak' },
			]}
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
			references={[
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
			references={[
				{ category: 'Dec', mark: 'callout', label: 'Peak' },
				{ value: 200, label: 'Floor' },
			]}
		/>
	),
}

// The labels of the current year show no year.
const YEAR = new Date().getFullYear()

const DATES = Array.from({ length: 8 }, (_, index) => ({
	day: `${YEAR}-01-${String(index + 5).padStart(2, '0')}`,
	orders: 200 + ((index * 137) % 500),
}))

const DATED_SERIES = [{ xKey: 'day' as const, yKey: 'orders' as const, yName: 'Orders' }]

/** Charts whose category labels are dates, which wait for the hydration. */
const DATED: Record<string, ReactElement> = {
	'horizontal date': (
		<BarChart aria-label="Orders" data={DATES} series={DATED_SERIES} orientation="horizontal" />
	),
	'horizontal time': (
		<BarChart
			aria-label="Orders"
			data={DATES}
			series={DATED_SERIES}
			orientation="horizontal"
			axes={{ x: { type: 'time' } }}
		/>
	),
	date: <BarChart aria-label="Orders" data={DATES} series={DATED_SERIES} />,
	time: (
		<LineChart
			aria-label="Orders"
			data={DATES}
			series={DATED_SERIES}
			axes={{ x: { type: 'time' } }}
		/>
	),
	'uneven time': (
		<LineChart
			aria-label="Orders"
			// The first five rows and the last one, so the last sits three days on.
			data={DATES.filter((_, index) => index < 5 || index === 7)}
			series={DATED_SERIES}
			axes={{ x: { type: 'time' } }}
			fill
		/>
	),
}

/** Six series whose switches take two rows of a legend from about 384 px. */
const REGIONS = [
	'North America',
	'South America',
	'Europe',
	'Middle East',
	'Asia Pacific',
	'Africa',
]

const NINE_REGIONS = [...REGIONS, 'Oceania', 'Central Asia', 'Caribbean']

const REGION_DATA = DATA.map((row, at) => ({
	...row,
	...Object.fromEntries(REGIONS.map((name, index) => [name, 100 + ((at * 37 + index * 53) % 400)])),
}))

const REGION_SERIES = REGIONS.map((name) => ({ xKey: 'm', yKey: name, yName: name }) as never)

/**
 * Charts with a legend of two rows. The second row takes its height from the
 * plot, so the labels that fit the plot change with it.
 */
const TWO_ROW_LEGENDS: Record<string, ReactElement> = {
	'two-row horizontal': (
		<BarChart
			aria-label="Regions"
			data={REGION_DATA}
			series={REGION_SERIES}
			orientation="horizontal"
			stacked
		/>
	),
	'two-row line': <LineChart aria-label="Regions" data={REGION_DATA} series={REGION_SERIES} />,
	'two-row titled bar': (
		<BarChart
			aria-label="Regions"
			title="Regions"
			data={REGION_DATA}
			series={REGION_SERIES}
			stacked
		/>
	),
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** A week of hours with no Sunday: 24 columns and 6 rows, so the grid takes a ratio of 4. */
const HOURS = DAYS.flatMap((day, row) =>
	Array.from({ length: 24 }, (_, hour) => ({
		day,
		hour: String(hour),
		// One cell has no datum, so the grid draws the no-data fill too.
		orders: row === 2 && hour === 5 ? null : ((row * 7 + hour * 3) % 11) * 10,
	})),
)

const HEAT_SERIES: [HeatmapChartSeries<(typeof HOURS)[number]>] = [
	{
		xKey: 'hour' as const,
		yKey: 'day' as const,
		colorKey: 'orders' as const,
		colorRange: ['oklch(0.962 0.044 156.743)', 'oklch(0.527 0.154 150.069)'],
	},
]

/**
 * Plot widths of part pixels for the heatmaps. At 701.8 px, a ratio of 4 gives
 * 175.45 px, which rounds to 175 px. The measure gives the drawing 702 px over
 * 4, 175.5 px, which rounds to 176 px. 641.6 px is the same case.
 */
const HEATMAP_PART_WIDTHS = [641.6, 701.8]

/**
 * A width at which the six rows of a heatmap are 8.5 px high, so the edges of
 * every second row are on a half pixel. Chromium shades a round corner in rows
 * of a quarter pixel, so a prepaint edge that misses the half pixel by a part
 * of a pixel changes the shade of each corner on it.
 */
const HEATMAP_HALF_PIXEL_WIDTH = 336

/**
 * A width of a heatmap where a side rail narrows the plot under the spark
 * width of the chart: the plot of the framed side is 328 px, and the chart
 * is not spark.
 */
const HEATMAP_RAIL_WIDTH = 400

/**
 * The heatmaps. The side rail narrows the plot from the `@sm` width of the
 * chart, and a bottom rail does not. The spark tier reads the width of the
 * chart, so the narrow case draws the spark side.
 */
const HEATMAPS: Record<string, ReactElement> = {
	heatmap: <HeatmapChart aria-label="Heat" data={HOURS} series={HEAT_SERIES} />,
	'heatmap with a bottom rail': (
		<HeatmapChart aria-label="Heat" data={HOURS} series={HEAT_SERIES} legend="bottom" />
	),
	'animated heatmap': <HeatmapChart aria-label="Heat" data={HOURS} series={HEAT_SERIES} animate />,
	// A rail at the start puts the plot at an offset of part pixels.
	'heatmap with a left rail': (
		<HeatmapChart aria-label="Heat" data={HOURS} series={HEAT_SERIES} legend="left" />
	),
}

/** The points of a scatter: two measures and a size, spread over both axes. */
const POINTS = Array.from({ length: 24 }, (_, index) => ({
	x: 2 + index * 3.7,
	y: 40 + ((index * 37) % 23) * 9,
	z: 1 + ((index * 11) % 7) * 6,
	w: 30 + ((index * 17) % 19) * 7,
}))

const PLAIN = [
	{ xKey: 'x' as const, yKey: 'y' as const, yName: 'Y' },
	{ xKey: 'x' as const, yKey: 'w' as const, yName: 'W' },
]

/**
 * The point charts. A bubble takes its largest diameter from the box, so its
 * radius follows the size of the box. A log axis and an axis title move the
 * plot and the ticks.
 */
const POINT_CHARTS: Record<string, ReactElement> = {
	scatter: <ScatterChart aria-label="Scatter" data={POINTS} series={PLAIN} />,
	bubble: (
		<BubbleChart
			aria-label="Bubbles"
			data={POINTS}
			series={[{ xKey: 'x', yKey: 'y', yName: 'Y', sizeKey: 'z' }]}
		/>
	),
	'animated scatter': <ScatterChart aria-label="Animated" data={POINTS} series={PLAIN} animate />,
	'titled log scatter': (
		<ScatterChart
			aria-label="Log"
			data={POINTS}
			series={PLAIN}
			axes={{ x: { scale: 'log', title: 'Distance' }, y: { title: 'Dwell' } }}
		/>
	),
}

/** The channel at `index` of `data`, or 0 past its end. */
function channel(data: Uint8ClampedArray, index: number): number {
	return data[index] ?? 0
}

/** Whether the pixel at `index` of `data` holds ink: a channel below near-white. */
function inked(data: Uint8ClampedArray, index: number): boolean {
	return (
		channel(data, index) < 240 || channel(data, index + 1) < 240 || channel(data, index + 2) < 240
	)
}

/** The most that a channel of the pixel at `index` differs between `a` and `b`. */
function channelDelta(a: Uint8ClampedArray, b: Uint8ClampedArray, index: number): number {
	return Math.max(
		Math.abs(channel(a, index) - channel(b, index)),
		Math.abs(channel(a, index + 1) - channel(b, index + 1)),
		Math.abs(channel(a, index + 2) - channel(b, index + 2)),
	)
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
		const red = channel(image.data, i)

		const green = channel(image.data, i + 1)

		const blue = channel(image.data, i + 2)

		const low = Math.min(red, green, blue)

		if (low >= 190 && low < 245 && Math.max(red, green, blue) - low < GRAY_SPREAD) count++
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

		if (channelDelta(a.data, b.data, i) > CHANNEL_TOLERANCE) changed++
	}

	return ink === 0 ? 0 : changed / ink
}

/**
 * The pixels that {@link difference} counts as changed: their box, and a
 * sample of them with the color before and after, so that a failure shows
 * which ink moved.
 */
function changedPixels(a: ImageData, b: ImageData): string {
	const changed: number[] = []

	for (let i = 0; i < a.data.length; i += 4) {
		if (!inked(a.data, i) && !inked(b.data, i)) continue

		if (channelDelta(a.data, b.data, i) > CHANNEL_TOLERANCE) changed.push(i / 4)
	}

	if (changed.length === 0) return 'no changed pixels'

	const xs = changed.map((pixel) => pixel % a.width)

	const ys = changed.map((pixel) => Math.floor(pixel / a.width))

	const color = (data: Uint8ClampedArray, pixel: number) =>
		[0, 1, 2].map((offset) => channel(data, pixel * 4 + offset)).join(',')

	const step = Math.max(1, Math.floor(changed.length / 12))

	const sample = changed
		.filter((_, index) => index % step === 0)
		.map(
			(pixel) =>
				`${pixel % a.width},${Math.floor(pixel / a.width)} ${color(a.data, pixel)} > ${color(b.data, pixel)}`,
		)

	return [
		`${changed.length} changed in x ${Math.min(...xs)}..${Math.max(...xs)}, y ${Math.min(...ys)}..${Math.max(...ys)}`,
		...sample,
	].join('\n')
}

/** The text slots of the plot whose place a failure names. */
const TEXT_SLOTS = [
	'chart-value-label',
	'chart-bar-label',
	'chart-reference-label',
	'chart-callout',
	'chart-reference-line',
]

/**
 * The drawn text and rules of `plot`, each as its slot, its text, and its box
 * in the plot, so that a failure names what moved.
 */
function textLayout(plot: HTMLElement): string {
	const origin = plot.getBoundingClientRect()

	const selector = TEXT_SLOTS.map((slot) => `[data-slot="${slot}"]`).join(', ')

	return [...plot.querySelectorAll(selector)]
		.flatMap((el) => {
			const box = el.getBoundingClientRect()

			if (box.width === 0 && box.height === 0) return []

			const at = [box.x - origin.x, box.y - origin.y, box.width, box.height].map((value) =>
				value.toFixed(1),
			)

			return [`${el.getAttribute('data-slot')} "${el.textContent ?? ''}" ${at.join(' ')}`]
		})
		.join('\n')
}

/** Each SVG text of `plot`, in document order, so that a failure names a label that drops or comes. */
function textList(plot: HTMLElement): string {
	return [...plot.querySelectorAll('text')].map((el) => el.textContent ?? '').join(', ')
}

/**
 * The place of each SVG text of `plot` in the plot, by its text and its count
 * among the texts that read the same. A failure names each label that moved.
 */
function textPlaces(plot: HTMLElement): Map<string, { x: number; y: number }> {
	const origin = plot.getBoundingClientRect()

	const places = new Map<string, { x: number; y: number }>()

	for (const el of plot.querySelectorAll('text')) {
		const box = el.getBoundingClientRect()

		if (box.width === 0 && box.height === 0) continue

		const text = el.textContent ?? ''

		let count = 1

		while (places.has(`${text} #${count}`)) count++

		places.set(`${text} #${count}`, { x: box.x - origin.x, y: box.y - origin.y })
	}

	return places
}

/**
 * The server markup of each chart, by its element. The markup does not read
 * the width of the box, so each width of a chart copies one server render.
 */
const markupByChart = new Map<ReactElement, HTMLElement>()

/** A copy of the server markup of `chart`, in a node outside the document. */
function markupCopy(chart: ReactElement): HTMLElement {
	let markup = markupByChart.get(chart)

	if (!markup) {
		markup = serverMarkup(chart)

		markupByChart.set(chart, markup)
	}

	return markup.cloneNode(true) as HTMLElement
}

/**
 * The plot of `chart` at `width` px in the server markup, and again after the
 * hydration has measured it and drawn the measured SVG in place of the
 * prepaint.
 *
 * @param plotWidth - The width of the plot. A side rail sets its width in the
 * fonts of the machine, so the container widens until the plot is this width.
 */
async function drawings(
	chart: ReactElement,
	width: number,
	signal: AbortSignal,
	plotWidth?: number,
) {
	const container = attach(markupCopy(chart))

	container.style.width = `${width}px`

	const plot = getSlot(container, 'chart-plot')

	if (plotWidth !== undefined) {
		container.style.width = `${width + plotWidth - plot.getBoundingClientRect().width}px`
	}

	expect(plot.querySelector('[data-slot=chart-prepaint]')).not.toBeNull()

	await frames()

	const before = await screenshotPixels(plot)

	const layout = `${textLayout(plot)}\ntexts: ${textList(plot)}`

	signal.throwIfAborted()

	const { onRecoverableError } = hydrate(container, chart)

	await frames()

	expect(onRecoverableError).not.toHaveBeenCalled()

	// The measured drawing replaces the prepaint.
	expect(plot.querySelector('[data-slot=chart-prepaint]')).toBeNull()

	return {
		before,
		after: await screenshotPixels(plot),
		layout: `${layout}\n-- measured --\n${textLayout(plot)}\ntexts: ${textList(plot)}`,
	}
}

/**
 * The first width of each step of the prepaint of `chart` after the first,
 * as its container query reads it. Each is the end of the query of the step
 * before, so a query that misses the start of its step still gives the width.
 */
function stepStarts(chart: ReactElement): number[] {
	const rules = markupCopy(chart).querySelector('[data-slot=chart-prepaint] style')?.textContent

	return [...(rules ?? '').matchAll(/\(width < ([\d.]+)px\)/g)].map((match) => Number(match[1]))
}

const shard = inject('shard')

/**
 * The cases of the shard of the run. The sequencer runs this file in each
 * shard (`split-sequencer.ts`), and the shards take the cases in turn. A run
 * with no `--shard` takes each case.
 */
function shardCases<T>(cases: T[]): T[] {
	return cases.filter((_, index) => index % shard.count === shard.index - 1)
}

/** A case of a chart, at a width, and at a plot width where the case names one. */
type ChartCase = { name: string; chart: ReactElement; width: number; plotWidth?: number }

describe('chart prepaint (real browser)', () => {
	it.for<ChartCase>(
		shardCases([
			...Object.entries({ ...CHARTS, ...POINT_CHARTS }).flatMap(([name, chart]) =>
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
			...Object.entries(HEATMAPS).flatMap(([name, chart]) => [
				...[...WIDTHS, HEATMAP_HALF_PIXEL_WIDTH, HEATMAP_RAIL_WIDTH].map((width) => ({
					name,
					chart,
					width,
				})),
				...HEATMAP_PART_WIDTHS.map((width) => ({ name, chart, width, plotWidth: width })),
			]),
		]),
	)(
		'draws the $name chart at $width px as the measure does',
		async ({ chart, width, plotWidth }, { signal }) => {
			const { before, after, layout } = await drawings(chart, width, signal, plotWidth)

			expect(
				difference(before, after),
				`${layout}\n-- pixels --\n${changedPixels(before, after)}`,
			).toBeLessThan(CHANGED_SHARE)

			expect(faintCount(before), layout).toBeNear(
				faintCount(after),
				Math.max(faintCount(after) * FAINT_SHARE, FAINT_FLOOR),
			)
		},
	)

	// A box exactly at the first width of a step, half a pixel under the width
	// of the step, where `clientWidth` rounds up to it. The query of the step
	// shows the step there, as the measure draws it.
	it('draws the bar chart at the start of each step as the measure does', async ({ signal }) => {
		const starts = stepStarts(BARS)

		expect(starts).not.toEqual([])

		for (const start of shardCases(starts)) {
			signal.throwIfAborted()

			const { before, after, layout } = await drawings(BARS, start, signal, start)

			expect(
				difference(before, after),
				`${start} px\n${layout}\n-- pixels --\n${changedPixels(before, after)}`,
			).toBeLessThan(CHANGED_SHARE)
		}
	})

	// A box of a fraction of a pixel, such as a dashboard tile, whose rows are a
	// share of the width of the board. The measure draws at the box in whole px,
	// so the prepaint draws there too, and no label moves when the measure lands.
	it.for(
		shardCases([
			{
				name: 'line',
				chart: <LineChart aria-label="Lines" data={DATA} series={SERIES} />,
				size: { width: 480.4, height: undefined },
			},
			// A tile of a fixed height caps the ratio of the chart, as a stat tile does.
			{
				name: 'capped',
				chart: (
					<BarChart
						aria-label="Bars"
						data={DATA}
						series={SERIES}
						aspectRatio="3/1"
						className="min-h-0 flex-1"
					/>
				),
				size: { width: 480.4, height: 140.35 },
			},
			// A height of part pixels takes whole px, as the box of the prepaint does.
			{
				name: 'fixed',
				chart: <LineChart aria-label="Lines" data={DATA} series={SERIES} height={140.5} />,
				size: { width: 480.4, height: undefined },
			},
			// With one row, the majority label would show from another width.
			{
				name: 'two-row seat',
				chart: (
					<SeatChart
						aria-label="Regions"
						majority={{ seats: 117, label: true }}
						groups={NINE_REGIONS.map((label, index) => ({
							label,
							seats: 20 + index,
							color: 'blue',
						}))}
						legend="bottom"
						aspectRatio="2/1"
					/>
				),
				size: { width: 820, height: undefined },
			},
			// The second row of a legend takes its height from the plot.
			...Object.entries(TWO_ROW_LEGENDS).flatMap(([name, chart]) =>
				[400, 480, 580, 640, 960].map((width) => ({
					name,
					chart,
					size: { width, height: undefined },
				})),
			),
		]),
	)(
		'draws the labels of the $name chart in a box of $size.width px where the measure does',
		async ({ chart, size }, { signal }) => {
			const container = attach(markupCopy(chart))

			container.style.width = `${size.width}px`

			if (size.height !== undefined) {
				container.style.height = `${size.height}px`

				container.style.display = 'flex'

				container.style.flexDirection = 'column'
			}

			const plot = getSlot(container, 'chart-plot')

			expect(plot.querySelector('[data-slot=chart-prepaint]')).not.toBeNull()

			await frames()

			const before = textPlaces(plot)

			signal.throwIfAborted()

			const { onRecoverableError } = hydrate(container, chart)

			await frames()

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(plot.querySelector('[data-slot=chart-prepaint]')).toBeNull()

			const after = textPlaces(plot)

			expect([...after.keys()]).toEqual([...before.keys()])

			for (const [label, place] of after) {
				const prepainted = before.get(label)

				expect(prepainted?.x, label).toBeNear(place.x, 0.05)

				expect(prepainted?.y, label).toBeNear(place.y, 0.05)
			}
		},
	)

	// The labels of this pie move apart in the height that two rows of legend
	// leave. With one row, they would draw at the wrong place first.
	it('waits for the measure where a two-row legend moves the callouts of a pie', async ({
		signal,
	}) => {
		const chart = (
			<PieChart
				aria-label="Regions"
				data={NINE_REGIONS.map((name, index) => ({ name, share: 10 + index * 7 }))}
				series={[{ xKey: 'name', yKey: 'share' }]}
				labels={{ callouts: true }}
				legend="bottom"
				aspectRatio="4/3"
			/>
		)

		const container = attach(serverMarkup(chart))

		container.style.width = '870px'

		const plot = getSlot(container, 'chart-plot')

		await frames()

		expect(textPlaces(plot).size).toBe(0)

		signal.throwIfAborted()

		hydrate(container, chart)

		await frames()

		expect(textPlaces(plot).size).toBe(NINE_REGIONS.length)
	})

	it.for(
		shardCases(
			Object.entries(DATED).flatMap(([name, chart]) =>
				WIDTHS.slice(1).map((width) => ({ name, chart, width })),
			),
		),
	)(
		'keeps the room of the $name labels at $width px before they show',
		async ({ chart, width }, { signal }) => {
			const container = attach(markupCopy(chart))

			container.style.width = `${width}px`

			const plot = getSlot(container, 'chart-plot')

			await frames()

			const before = textPlaces(plot)

			signal.throwIfAborted()

			const { onRecoverableError, consoleError } = hydrate(container, chart)

			await frames()

			expect(onRecoverableError).not.toHaveBeenCalled()

			expect(consoleError).not.toHaveBeenCalled()

			const after = textPlaces(plot)

			// The labels of the value axis show before and after. The dates show only after.
			expect([...before.keys()].filter((label) => !label.startsWith(' #'))).not.toEqual([])

			for (const [label, place] of before) {
				if (label.startsWith(' #')) continue

				expect(after.get(label)?.x, label).toBeNear(place.x, 0.05)

				expect(after.get(label)?.y, label).toBeNear(place.y, 0.05)
			}
		},
	)

	// A pie has no gridlines, so the count of faint pixels reads only the
	// antialiasing of the edges of the slices.
	it.for(
		shardCases([
			...Object.entries(SECTORS).flatMap(([name, chart]) =>
				WIDTHS.map((width) => ({ name, chart, width })),
			),
			// Each slice is thin enough at this size that the measure narrows its gap.
			{
				name: 'thin',
				chart: <PieChart aria-label="Thin" data={THIN} series={SLICES} legend={false} />,
				width: WIDTHS[0] ?? 0,
			},
			// The measure narrows the gap of a slice that takes almost the whole pie.
			{
				name: 'dominant',
				chart: <PieChart aria-label="Dominant" data={DOMINANT} series={SLICES} />,
				width: WIDTHS[0] ?? 0,
			},
			// A slice of more than half the pie keeps its narrowed gap inside itself.
			...WIDTHS.flatMap((width) => [
				{ name: 'wide', chart: WIDE_PIE, width },
				{ name: 'wide donut', chart: WIDE_DONUT, width },
			]),
			// A fixed height that limits the radius of the pie.
			{
				name: 'short',
				chart: <PieChart aria-label="Short" data={SHARES} series={SLICES} height={160} />,
				width: WIDTHS[3] ?? 0,
			},
		]),
	)(
		'draws the $name pie at $width px as the measure does',
		async ({ chart, width }, { signal }) => {
			const { before, after } = await drawings(chart, width, signal)

			expect(difference(before, after)).toBeLessThan(SECTOR_CHANGED_SHARE)
		},
	)
})
