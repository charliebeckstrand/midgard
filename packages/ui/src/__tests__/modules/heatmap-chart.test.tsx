import { describe, expect, vi } from 'vitest'
import type { HeatmapChartSeries } from '../../modules/chart'
import { HeatmapChart } from '../../modules/chart'
import { GUTTER_GAP } from '../../modules/chart/engine/chart-constants'
import { ChartFullscreenContext } from '../../modules/chart/engine/context'
import { REDUCED_MOTION_QUERY } from '../../utilities/media-query'
import { textExtent } from '../../utilities/text-extent'
import {
	act,
	allBySlot,
	bySlot,
	expectAnnouncement,
	fireEvent,
	getSlot,
	liveRegion,
	renderUI,
	screen,
	stubMatchMedia,
} from '../helpers'
import { it } from '../helpers/fake-clock'
import { CLICK, KEY } from '../helpers/press'
import { CHART_RECEDE } from '../helpers/recede'
import { stubRunningTransitions } from '../helpers/running-transitions'

type Row = { day: string; hour: string; commits: number }

const ROWS: Row[] = [
	{ day: 'Mon', hour: '9', commits: 1 },
	{ day: 'Mon', hour: '10', commits: 9 },
	{ day: 'Tue', hour: '9', commits: 5 },
	// (Tue, 10) omitted: a no-data cell.
]

const RANGE = ['#f7fee7', '#365314']

const SERIES = [
	{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: RANGE, colorName: 'Commits' },
] satisfies [HeatmapChartSeries<Row>]

const cellRects = (container: HTMLElement) =>
	Array.from(container.querySelectorAll('[data-slot="heatmap-cells"] rect'))

/** How many cells the probe dims. */
const dimmedCount = (container: HTMLElement) =>
	cellRects(container).filter((rect) => rect.getAttribute('class')?.includes(CHART_RECEDE)).length

/**
 * A screen rect for the plot. jsdom reports a zero box, so the pointer math
 * resolves against this rect. It starts at (100, 50), so a raw client delta
 * lands on the wrong cell.
 */
const HIT_BOX = {
	left: 100,
	top: 50,
	right: 340,
	bottom: 210,
	width: 240,
	height: 160,
	x: 100,
	y: 50,
	toJSON: () => ({}),
} as DOMRect

/** The `chart-hit` layer of the chart, with {@link HIT_BOX} as its screen rect. */
const hitLayer = (container: HTMLElement) => {
	const hit = getSlot(container, 'chart-hit')

	hit.getBoundingClientRect = () => HIT_BOX

	return hit
}

describe('HeatmapChart', () => {
	it('fills its container with no max-width cap, as the other charts do', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} />,
		)

		const root = getSlot(container, 'chart')

		expect(root).toHaveClass('w-full')

		expect(root.className).not.toMatch(/(^|\s)max-w-/)
	})

	it('draws its title and subtitle above the grid, and the title names the figure', () => {
		const { container } = renderUI(
			<HeatmapChart
				title="Commits"
				subtitle="By weekday and hour"
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
			/>,
		)

		const header = getSlot(container, 'chart-header')

		expect(header).toHaveTextContent('Commits')

		expect(header).toHaveTextContent('By weekday and hour')

		expect(screen.getByRole('figure', { name: 'Commits' })).toBe(getSlot(container, 'chart-figure'))
	})

	it('draws one cell per grid slot, shaded from the series colorRange', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		// 2 rows × 2 columns.
		const rects = cellRects(container)

		expect(rects).toHaveLength(4)

		// Finite cells carry an inline fill; the low and high values differ.
		const fills = rects.map((rect) => rect.getAttribute('fill'))

		expect(fills.filter(Boolean).length).toBe(3)

		expect(fills[0]).not.toBe(fills[1])

		// The missing (Tue, 10) pair takes the neutral no-data fill, not a scale color.
		const noData = rects.find((rect) => rect.getAttribute('fill') === null)

		expect(noData?.getAttribute('class')).toContain('fill-zinc')
	})

	it('reads a null colorKey as no data, as the choropleth reads it, not as 0', () => {
		const rows: { day: string; hour: string; commits: number | null }[] = [
			...ROWS,
			{ day: 'Tue', hour: '10', commits: null },
		]

		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={rows}
				series={[{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: RANGE }]}
				width={400}
			/>,
		)

		// The no-data cell has no fill attribute, because it takes the neutral class.
		const last = cellRects(container).at(-1)

		expect(last?.getAttribute('fill')).toBeNull()

		expect(last?.getAttribute('class')).toContain('fill-zinc')
	})

	it('separates a skewed field under quantile binning that a linear scale flattens', () => {
		// Three cells sit at the bottom of the range and one far above it. A linear
		// scale drops the low three into one bin; quantile cuts between them.
		const skewed = [
			{ day: 'Mon', hour: '9', commits: 1 },
			{ day: 'Mon', hour: '10', commits: 2 },
			{ day: 'Tue', hour: '9', commits: 3 },
			{ day: 'Tue', hour: '10', commits: 400 },
		]

		const fillsFor = (binning?: 'linear' | 'quantile') => {
			const { container } = renderUI(
				<HeatmapChart
					aria-label="Commits"
					data={skewed}
					series={[{ ...(SERIES[0] as HeatmapChartSeries<Row>), bins: 4, binning }]}
					width={400}
				/>,
			)

			return cellRects(container).map((rect) => rect.getAttribute('fill'))
		}

		expect(new Set(fillsFor('linear')).size).toBeLessThan(new Set(fillsFor('quantile')).size)
	})

	it('carries full value parity in the visually-hidden table', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		const table = bySlot(container, 'chart-table')

		expect(table).not.toBeNull()

		// Row headers are the x categories; the em-dash marks the absent cell.
		expect(table?.textContent).toContain('Mon')

		expect(table?.textContent).toContain('—')
	})

	it('names the value in the corner of the data table', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Activity" data={ROWS} series={SERIES} width={400} />,
		)

		// Every cell holds a count of commits, so the corner above the row headers names it.
		expect(getSlot(container, 'chart-table').querySelector('thead td')?.textContent).toBe('Commits')
	})

	it('keeps a prop that the heatmap does not take off the plot region', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits per day"
				data={ROWS}
				series={SERIES}
				width={400}
				{...{ 'data-stray': 'leak' }}
			/>,
		)

		expect(bySlot(container, 'chart-plot')).not.toHaveAttribute('data-stray')
	})

	it('names the plot and renders the range legend by default', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits per day" data={ROWS} series={SERIES} width={400} />,
		)

		expect(bySlot(container, 'chart-plot')?.getAttribute('aria-label')).toBe('Commits per day')

		// The shared range legend paints the colorRange stops as a gradient bar.
		expect(bySlot(container, 'heatmap-range-track')?.getAttribute('style')).toContain(
			'--range-ramp: #f7fee7, #365314',
		)
	})

	it('drops the legend when legend is false', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} legend={false} />,
		)

		expect(bySlot(container, 'heatmap-legend-box')).toBeNull()
	})

	it('selects no text in the chart, legend included', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		expect(bySlot(container, 'chart')).toHaveClass(
			'select-none',
			'**:select-none',
			'[-webkit-touch-callout:none]',
		)
	})

	it('stands the scale bar vertical beside the plot by default', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		const track = bySlot(container, 'heatmap-range-track')

		expect(track?.getAttribute('aria-orientation')).toBe('vertical')

		// Low at the bottom, high at the top: from the chart's `@sm`, the gradient
		// runs upward. Below it, the bar lies flat under the plot.
		expect(track?.getAttribute('class')).toContain(
			'@sm:bg-[linear-gradient(to_top,var(--range-ramp))]',
		)
	})

	it('lays the scale bar horizontal when placed on the bottom', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} legend="bottom" />,
		)

		const track = bySlot(container, 'heatmap-range-track')

		expect(track?.getAttribute('aria-orientation')).toBe('horizontal')

		// Low at the left, high at the right: the gradient runs rightward at every width.
		expect(track?.getAttribute('class')).toContain(
			'bg-[linear-gradient(to_right,var(--range-ramp))]',
		)

		expect(track?.getAttribute('class')).not.toContain('to_top')
	})

	it('accepts the { type, placement } object form', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
				legend={{ placement: 'left' }}
			/>,
		)

		// A left placement is a side rail: vertical, like the default right.
		expect(bySlot(container, 'heatmap-range-track')?.getAttribute('aria-orientation')).toBe(
			'vertical',
		)
	})

	it('drops the scale bar at the spark tier', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={120} />,
		)

		// Under the spark width the chrome strips to bare marks: no legend.
		expect(bySlot(container, 'heatmap-legend-box')).toBeNull()
	})

	it('drops a side placement to a horizontal row in a box too narrow for a rail', () => {
		const { container } = renderUI(
			// Right is a side rail, but the box is under the compact width, so the bar
			// moves to a horizontal row under the plot the way a side legend stacks.
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={300} legend="right" />,
		)

		expect(bySlot(container, 'heatmap-range-track')?.getAttribute('aria-orientation')).toBe(
			'horizontal',
		)
	})

	// A horizontal bar reads the x of the pointer, and a vertical bar reads its y.
	// Each probe lands a class and dims the cells outside it: the reciprocal of
	// the map filter of the choropleth.
	it.for([
		{
			name: 'probes a horizontal bar along its own axis, dimming cells outside the class',
			legend: 'bottom',
			point: { clientX: 10 },
		},
		{
			name: 'dims cells outside the probed bin on range-legend hover',
			legend: undefined,
			point: { clientY: 10 },
		},
	] as const)('$name', ({ legend, point }) => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} legend={legend} />,
		)

		const track = getSlot(container, 'heatmap-range-track')

		// Nothing dims until the bar is probed.
		expect(dimmedCount(container)).toBe(0)

		fireEvent.pointerMove(track, point)

		expect(dimmedCount(container)).toBeGreaterThan(0)

		fireEvent.pointerLeave(track)

		expect(dimmedCount(container)).toBe(0)
	})

	it('clears the dim when the legend unmounts mid-probe', () => {
		// A removed bar gets no pointerleave, so only its unmount can clear the probe.
		const chart = (legend: boolean) => (
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} legend={legend} />
		)

		const { container, rerender } = renderUI(chart(true))

		fireEvent.pointerMove(getSlot(container, 'heatmap-range-track'), { clientY: 10 })

		expect(dimmedCount(container)).toBeGreaterThan(0)

		rerender(chart(false))

		expect(bySlot(container, 'heatmap-range-track')).toBeNull()

		expect(dimmedCount(container)).toBe(0)
	})

	it('rings each cell the probe holds lit, so the end of the scale at the surface reads', () => {
		// The dim fades the other cells toward the surface. A lit cell at the end
		// of the scale that matches the surface then has their color, so it needs
		// the ring.
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		const track = bySlot(container, 'heatmap-range-track') as Element

		expect(bySlot(container, 'heatmap-probed')).toBeNull()

		fireEvent.pointerMove(track, { clientY: 10 })

		const lit = cellRects(container).length - dimmedCount(container)

		const rings = allBySlot(container, 'heatmap-probed-cell')

		expect(rings).toHaveLength(lit)

		// Each is the cell mark: the halo, then the ring in the selection ink.
		expect(rings[0]?.querySelectorAll('rect')[1]?.getAttribute('class')).toContain(
			'stroke-zinc-900',
		)

		fireEvent.pointerLeave(track)

		expect(bySlot(container, 'heatmap-probed')).toBeNull()
	})

	it('gives the reading back to the keyboard when the pointer leaves the range track', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		const track = getSlot(container, 'heatmap-range-track')

		const max = track.getAttribute('aria-valuemax')

		fireEvent.keyDown(track, { key: 'End' })

		expect(track).toHaveAttribute('aria-valuenow', max)

		const lit = dimmedCount(container)

		// Below the bar of zero size, so the pointer reads the min.
		fireEvent.pointerMove(track, { clientY: 10 })

		expect(track).not.toHaveAttribute('aria-valuenow', max)

		fireEvent.pointerLeave(track)

		expect(track).toHaveAttribute('aria-valuenow', max)

		expect(dimmedCount(container)).toBe(lit)
	})

	it('holds the end of the range track where an arrow has no class left', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		const track = getSlot(container, 'heatmap-range-track')

		fireEvent.keyDown(track, { key: 'End' })

		fireEvent.keyDown(track, { key: 'ArrowUp' })

		expect(track).toHaveAttribute('aria-valuenow', track.getAttribute('aria-valuemax'))

		// The center of the last class, and then the end of the bar.
		fireEvent.keyDown(track, { key: 'ArrowDown' })

		fireEvent.keyDown(track, { key: 'ArrowUp' })

		expect(track).not.toHaveAttribute('aria-valuenow', track.getAttribute('aria-valuemax'))

		fireEvent.keyDown(track, { key: 'ArrowUp' })

		expect(track).toHaveAttribute('aria-valuenow', track.getAttribute('aria-valuemax'))

		fireEvent.keyDown(track, { key: 'Home' })

		fireEvent.keyDown(track, { key: 'ArrowDown' })

		expect(track).toHaveAttribute('aria-valuenow', track.getAttribute('aria-valuemin'))
	})

	it('reads the key over a pointer that rests on the range track', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		const track = getSlot(container, 'heatmap-range-track')

		fireEvent.pointerMove(track, { clientY: 10 })

		fireEvent.keyDown(track, { key: 'End' })

		expect(track).toHaveAttribute('aria-valuenow', track.getAttribute('aria-valuemax'))
	})

	it('moves a held probe to its class in new data', () => {
		const chart = (scale: number) => (
			<HeatmapChart
				aria-label="Commits"
				data={ROWS.map((row) => ({ ...row, commits: row.commits * scale }))}
				series={SERIES}
				width={400}
			/>
		)

		const { container, rerender } = renderUI(chart(1))

		const track = getSlot(container, 'heatmap-range-track')

		fireEvent.keyDown(track, { key: 'End' })

		// A smaller scale holds the reading at its end.
		rerender(chart(0.5))

		expect(track).toHaveAttribute('aria-valuenow', track.getAttribute('aria-valuemax'))

		// The held value is the max of the old data. It is in the lowest class of
		// the new data, as the min is.
		rerender(chart(10))

		const lit = cellRects(container).map(
			(cell) => !cell.getAttribute('class')?.includes(CHART_RECEDE),
		)

		fireEvent.keyDown(track, { key: 'Home' })

		expect(track).toHaveAttribute('aria-valuenow', track.getAttribute('aria-valuemin'))

		expect(
			cellRects(container).map((cell) => !cell.getAttribute('class')?.includes(CHART_RECEDE)),
		).toEqual(lit)
	})

	it('keeps a keyboard-owned probe when the pointer leaves a focused range track', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		const track = getSlot(container, 'heatmap-range-track')

		// Focus the track (keyboard ownership), then probe a class so cells dim. The
		// track reads the keyboard's ring (`:focus-visible`). The test sets that match
		// itself. jsdom guesses it from the last key press and the last element that
		// matched, and an earlier test in the worker can leave a removed element as
		// that last match.
		const matches = Element.prototype.matches

		vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
			this: Element,
			selector: string,
		) {
			return selector === ':focus-visible'
				? this === document.activeElement
				: matches.call(this, selector)
		})

		act(() => track.focus())

		expect(track.matches(':focus-visible')).toBe(true)

		fireEvent.pointerMove(track, { clientY: 10 })

		expect(dimmedCount(container)).toBeGreaterThan(0)

		// A pointer passing off the bar while it holds focus must not wipe the probe
		// out from under the keyboard: the dimming and probe survive.
		fireEvent.pointerLeave(track)

		expect(dimmedCount(container)).toBeGreaterThan(0)

		// A real blur still clears it.
		fireEvent.blur(track)

		expect(dimmedCount(container)).toBe(0)
	})

	it('reserves the y gutter for proportional row labels so the widest clears the frame edge', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		// The left y-axis labels are right-anchored at `plot.x - GUTTER_GAP`, so this
		// x is the widest label's right edge. The width comes from the table of the
		// font, as on the server and in the browser.
		const label = container.querySelector('[data-slot="chart-axis-y"] text')

		const x = Number(label?.getAttribute('x'))

		// The widest label starts at the frame edge.
		const widest = Math.max(...['Mon', 'Tue'].map((day) => textExtent(day, 'sm')?.width ?? 0))

		// The coordinates round to a thousandth of a px.
		expect(x).toBeNear(widest, 0.001)
	})

	it('cuts a row label past the gutter with an ellipsis and keeps it whole in the table', () => {
		const long = 'Email newsletters'

		const { container } = renderUI(
			<HeatmapChart
				aria-label="Visits"
				data={[...ROWS, { day: long, hour: '9', commits: 3 }]}
				series={SERIES}
				width={400}
			/>,
		)

		const labels = [...container.querySelectorAll('[data-slot="chart-axis-y"] text')].map(
			(text) => text.textContent,
		)

		expect(labels.slice(0, 2)).toEqual(['Mon', 'Tue'])

		expect(labels[2]).toMatch(/^Email.*…$/)

		expect(container.querySelector('table')?.textContent).toContain(long)
	})

	it('resolves the cell under the pointer, not one offset by the plot gutter', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		// The rect starts at (100, 50): a raw client delta would drop that origin
		// and land on the wrong cell, the bug this guards.
		const hit = hitLayer(container)

		// The arrow's `top` encodes the resolved cell's bin (high value → high on the
		// bar → small top%), so it reads back which cell the pointer resolved to.
		const arrowTop = () => {
			const style =
				container
					.querySelector('[data-slot="heatmap-range-arrow"][data-orientation="vertical"]')
					?.getAttribute('style') ?? ''

			return Number(style.match(/top:\s*([\d.]+)%/)?.[1] ?? Number.NaN)
		}

		// Columns are ['9', '10'], rows ['Mon', 'Tue']: Mon/10 = 9 (the max), Mon/9 = 1 (the min).
		// Top-right cell: the max sits high on the bar.
		fireEvent.pointerMove(hit as Element, { clientX: 330, clientY: 70 })

		const high = arrowTop()

		// Top-left cell: the min sits low on the bar.
		fireEvent.pointerMove(hit as Element, { clientX: 130, clientY: 70 })

		const low = arrowTop()

		expect(Number.isNaN(high)).toBe(false)

		expect(Number.isNaN(low)).toBe(false)

		expect(high).toBeLessThan(low)
	})

	it('keeps the readout closed after Escape until the pointer reads another cell', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		const hit = hitLayer(container)

		// The top-right cell, Mon at 10.
		fireEvent.pointerMove(hit, { clientX: 330, clientY: 70 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Mon')

		// Escape closes the readout wherever the focus is (WCAG 1.4.13).
		fireEvent.keyDown(document.body, { key: 'Escape' })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// A move inside the same cell keeps it closed.
		fireEvent.pointerMove(hit, { clientX: 334, clientY: 74 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// The bottom-right cell, Tue at 10.
		fireEvent.pointerMove(hit, { clientX: 330, clientY: 200 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Tue')
	})

	it('pins the pointed cell on click under trigger click, ignoring hover', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
				tooltip={{ trigger: 'click' }}
			/>,
		)

		const hit = hitLayer(container)

		// The hit layer reads as clickable.
		expect(hit.getAttribute('class')).toContain('cursor-pointer')

		// Movement no longer opens the readout under the click trigger.
		fireEvent.pointerMove(hit, { clientX: 330, clientY: 70 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// A click on the top-right cell (Mon/10 = 9) pins its readout.
		fireEvent.click(hit, { clientX: 330, clientY: 70 })

		const tooltip = bySlot(container, 'tooltip-content')

		expect(tooltip?.textContent).toContain('Mon')

		expect(tooltip?.textContent).toContain('9')

		// A second click of the same cell dismisses it.
		fireEvent.click(hit, { clientX: 330, clientY: 70 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('closes a pinned readout when its cell leaves the grid', () => {
		const full: Row[] = [...ROWS, { day: 'Tue', hour: '10', commits: 3 }]

		const pinned = (rows: Row[]) => (
			<HeatmapChart
				aria-label="Commits"
				data={rows}
				series={SERIES}
				width={400}
				tooltip={{ trigger: 'click' }}
			/>
		)

		const { container, rerender } = renderUI(pinned(full))

		const hit = hitLayer(container)

		// Pin the bottom-right cell, Tue at 10.
		fireEvent.click(hit, { clientX: 330, clientY: 200 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Tue')

		// A filter drops Tuesday and hour 10, so the grid holds one cell.
		rerender(pinned(full.slice(0, 1)))

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('paints equal values in one bin with a finite legend', () => {
		const flat = ROWS.map((row) => ({ ...row, commits: 4 }))

		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={flat} series={SERIES} width={400} />,
		)

		const fills = new Set(
			cellRects(container)
				.map((rect) => rect.getAttribute('fill'))
				.filter(Boolean),
		)

		expect(fills.size).toBe(1)

		expect(container.textContent).not.toContain('NaN')
	})
})

describe('HeatmapChart cell clicks', () => {
	// A heatmap cell is named by a pair of keys and not by one id, so it
	// reports its own identity rather than the `(id, index)` a map region does.
	it('mounts the hit layer for a cell-click report alone', () => {
		const onCellClick = vi.fn()

		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
				tooltip={false}
				onCellClick={onCellClick}
			/>,
		)

		const hit = bySlot(container, 'chart-hit')

		expect(hit).not.toBeNull()

		expect(hit?.getAttribute('class')).toContain('cursor-pointer')
	})

	it('reports the clicked cell by its two keys and its matrix position', () => {
		const onCellClick = vi.fn()

		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
				onCellClick={onCellClick}
			/>,
		)

		const hit = hitLayer(container)

		// Columns are ['9', '10'] and rows ['Mon', 'Tue'], so the top-left cell is
		// Mon at hour 9: matrix position [0, 0].
		fireEvent.click(hit, { clientX: 130, clientY: 70 })

		expect(onCellClick).toHaveBeenCalledWith({ x: '9', y: 'Mon' }, [0, 0], CLICK)
	})

	it('draws the labels of an axis format, and reports the clicked cell by its raw keys', () => {
		const onCellClick = vi.fn()

		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
				axes={{ x: { format: (hour) => `${hour}h` } }}
				onCellClick={onCellClick}
			/>,
		)

		const columns = [...container.querySelectorAll('[data-slot="chart-axis-x"] text')].map(
			(text) => text.textContent,
		)

		expect(columns).toEqual(['9h', '10h'])

		fireEvent.click(hitLayer(container), { clientX: 130, clientY: 70 })

		expect(onCellClick).toHaveBeenCalledWith({ x: '9', y: 'Mon' }, [0, 0], CLICK)
	})

	it('draws no axis labels under axes={false}, and the cells fill the frame', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} axes={false} />,
		)

		expect(container.querySelectorAll('[data-slot^="chart-axis"] text')).toHaveLength(0)

		expect(Number(cellRects(container)[0]?.getAttribute('x'))).toBeLessThan(GUTTER_GAP)
	})
})

describe('HeatmapChart axis titles', () => {
	const titled = { x: { title: 'Hour' }, y: { title: 'Day' } }

	it('draws the title of each axis past its labels in a box with room for titles', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={600}
				height={300}
				axes={titled}
			/>,
		)

		const titles = [...(bySlot(container, 'chart-axis-titles')?.querySelectorAll('text') ?? [])]

		expect(titles.map((title) => title.textContent)).toEqual(['Day', 'Hour'])

		// The row title rotates along the gutter, left of the row labels.
		const rowLabel = container.querySelector('[data-slot="chart-axis-y"] text')

		const [day, hour] = titles

		expect(day?.getAttribute('transform')).toContain('rotate(-90')

		expect(Number(day?.getAttribute('x'))).toBeLessThan(
			Number(rowLabel?.getAttribute('x')) - (textExtent('Mon', 'sm')?.width ?? 0),
		)

		// The column title sits below the column labels.
		const columnLabel = container.querySelector('[data-slot="chart-axis-x"] text')

		expect(Number(hour?.getAttribute('y'))).toBeGreaterThan(Number(columnLabel?.getAttribute('y')))
	})

	it('drops the titles in a box with no room for them, and the plot takes their bands', () => {
		const render = (axes?: typeof titled) =>
			renderUI(
				<HeatmapChart
					aria-label="Commits"
					data={ROWS}
					series={SERIES}
					width={400}
					height={200}
					axes={axes}
				/>,
			).container

		const withTitles = render(titled)

		expect(bySlot(withTitles, 'chart-axis-titles')).toBeNull()

		expect(cellRects(withTitles)[0]?.getAttribute('x')).toBe(
			cellRects(render())[0]?.getAttribute('x'),
		)
	})

	it('shows the priority axis labels where both axes do not fit', () => {
		// The months fit the width alone, but not beside the gutter of the rows.
		const months = [
			'January',
			'February',
			'March',
			'April',
			'May',
			'June',
			'July',
			'August',
			'September',
		]

		const channels = ['Email newsletters', 'Organic search', 'Paid social', 'Direct traffic']

		const data = channels.flatMap((day) => months.map((hour) => ({ day, hour, commits: 1 })))

		const render = (priority?: 'x' | 'y') =>
			renderUI(
				<HeatmapChart
					aria-label="Commits"
					data={data}
					series={SERIES}
					width={576}
					height={240}
					axes={{ priority, x: { title: 'Month' }, y: { title: 'Channel' } }}
				/>,
			).container

		const labels = (container: HTMLElement, axis: 'x' | 'y') =>
			container.querySelectorAll(`[data-slot="chart-axis-${axis}"] text`).length

		// A title shows only with the labels of its axis.
		const titles = (container: HTMLElement) =>
			[...(bySlot(container, 'chart-axis-titles')?.querySelectorAll('text') ?? [])].map(
				(title) => title.textContent,
			)

		const rows = render()

		expect(labels(rows, 'y')).toBeGreaterThan(0)

		expect(labels(rows, 'x')).toBe(0)

		expect(titles(rows)).toEqual(['Channel'])

		const columns = render('x')

		expect(labels(columns, 'x')).toBeGreaterThan(0)

		expect(labels(columns, 'y')).toBe(0)

		expect(titles(columns)).toEqual(['Month'])
	})
})

describe('HeatmapChart cell rings', () => {
	/** The ring of a mark, as the rect attributes it draws at. The halo draws first, under it. */
	const ring = (container: HTMLElement, slot: string) => {
		const rect = bySlot(container, slot)?.lastElementChild

		return rect
			? ['x', 'y', 'width', 'height'].map((name) => Number(rect.getAttribute(name)))
			: null
	}

	/** Where a cell's ring draws: its rect, outset by half the stroke. */
	const expectedRing = (container: HTMLElement, index: number) => {
		const cell = cellRects(container)[index] as Element

		const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((name) =>
			Number(cell.getAttribute(name)),
		) as [number, number, number, number]

		return [x - 1, y - 1, width + 2, height + 2]
	}

	it('rings the keyboard cell with the tooltip off, the cell that Enter fires', () => {
		const onCellClick = vi.fn()

		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
				tooltip={false}
				onCellClick={onCellClick}
			/>,
		)

		const plot = getSlot(container, 'chart-plot')

		expect(ring(container, 'heatmap-pointed')).toBeNull()

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(ring(container, 'heatmap-pointed')).toEqual(expectedRing(container, 0))

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(ring(container, 'heatmap-pointed')).toEqual(expectedRing(container, 1))

		fireEvent.keyDown(plot, { key: 'Enter' })

		expect(onCellClick).toHaveBeenCalledWith({ x: '10', y: 'Mon' }, [0, 1], KEY)

		fireEvent.keyDown(plot, { key: 'Escape' })

		expect(ring(container, 'heatmap-pointed')).toBeNull()
	})

	it('rings the cell under the pointer and keeps every cell at full strength', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		const hit = hitLayer(container)

		// The top-right cell: Mon at hour 10.
		fireEvent.pointerMove(hit, { clientX: 330, clientY: 70 })

		expect(ring(container, 'heatmap-pointed')).toEqual(expectedRing(container, 1))

		expect(dimmedCount(container)).toBe(0)
	})

	it('rings the selected cell and dims no other', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
				selectedCell={{ x: '9', y: 'Tue' }}
			/>,
		)

		expect(ring(container, 'heatmap-selected')).toEqual(expectedRing(container, 2))

		expect(dimmedCount(container)).toBe(0)

		// The pointed cell that is also the selected cell takes the one ring.
		fireEvent.keyDown(getSlot(container, 'chart-plot'), { key: 'ArrowDown' })

		fireEvent.keyDown(getSlot(container, 'chart-plot'), { key: 'ArrowDown' })

		expect(ring(container, 'heatmap-pointed')).toBeNull()

		expect(ring(container, 'heatmap-selected')).toEqual(expectedRing(container, 2))
	})

	it('marks nothing for a pair that names no cell', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
				selectedCell={{ x: '11', y: 'Mon' }}
			/>,
		)

		expect(bySlot(container, 'heatmap-rings')).toBeNull()
	})
})

describe('HeatmapChart animate', () => {
	/** Whether each cell, in order, carries the wash transition. */
	const washed = (container: HTMLElement) =>
		cellRects(container).map(
			(rect) => rect.getAttribute('class')?.includes('transition-[fill]') ?? false,
		)

	it('takes no transition on a static heatmap', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} />,
		)

		expect(washed(container)).toEqual([false, false, false, false])
	})

	it('washes the colors into every cell at once', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} animate />,
		)

		expect(washed(container)).toEqual([true, true, true, true])

		// The cells carry their colors, and the CSS transition washes them in. No
		// cell carries a delay of its own, so a later data change crossfades on
		// the same beat.
		expect(cellRects(container)[0]).toHaveAttribute('fill')

		for (const rect of cellRects(container)) expect(rect.getAttribute('style')).toBeNull()
	})

	it('sweeps the reveal column by column, then crossfades a data change at once', async () => {
		const wash = stubRunningTransitions('fill')

		const chart = (rows: Row[]) => (
			<HeatmapChart aria-label="Commits" data={rows} series={SERIES} width={400} animate="sweep" />
		)

		const { container, rerender } = renderUI(chart(ROWS))

		const delays = () =>
			cellRects(container).map((rect) => (rect as SVGElement).style.transitionDelay)

		// Row-major: Mon 9, Mon 10, Tue 9, Tue 10. The second column washes last.
		expect(delays()).toEqual(['0ms', '300ms', '0ms', '300ms'])

		await wash.land()

		// The sweep retires with the reveal, so a data change waits for no column.
		rerender(chart([{ day: 'Mon', hour: '9', commits: 9 }, ...ROWS.slice(1)]))

		expect(delays()).toEqual(['', '', '', ''])
	})

	it('plays no wash under reduced motion', () => {
		stubMatchMedia((query) => query === REDUCED_MOTION_QUERY)

		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={ROWS} series={SERIES} width={400} animate />,
		)

		// The grid mounts at rest. The transition stands for a later data change,
		// and `motion-reduce` drops it for this reader.
		expect(cellRects(container)[0]).toHaveAttribute('fill')
	})
})

describe('HeatmapChart context menu', () => {
	it('names the right-clicked cell to a function-form menu by its row-major index', () => {
		const items = vi.fn(() => [])

		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={ROWS}
				series={SERIES}
				width={400}
				contextMenu={{ items }}
			/>,
		)

		const hit = hitLayer(container)

		// The bottom-left cell, Tue at hour 9: row 1 and column 0 of two columns.
		fireEvent.pointerMove(hit, { clientX: 130, clientY: 200 })

		fireEvent.contextMenu(hit, { clientX: 130, clientY: 200 })

		expect(items).toHaveBeenLastCalledWith({ index: 2, series: null, label: '9, Tue' })
	})
})

describe('the range legend under quantile binning', () => {
	it('emphasizes the class the host assigns the probed value to', () => {
		// Quantile binning puts the threshold at 2.5, so a probe at 3 falls in the
		// upper class with 100. Equal intervals over 1–100 would put it with 1 and 2.
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Load"
				width={400}
				data={[
					{ day: 'Mon', hour: '9', n: 1 },
					{ day: 'Mon', hour: '10', n: 2 },
					{ day: 'Tue', hour: '9', n: 3 },
					{ day: 'Tue', hour: '10', n: 100 },
				]}
				series={[
					{
						xKey: 'hour',
						yKey: 'day',
						colorKey: 'n',
						colorRange: ['#fff', '#000'],
						binning: 'quantile',
					},
				]}
			/>,
		)

		const track = getSlot(container, 'heatmap-range-track')

		track.getBoundingClientRect = () =>
			({ left: 0, top: 0, width: 20, height: 99, right: 20, bottom: 99, x: 0, y: 0 }) as DOMRect

		// Value 3 sits at (3 − 1) / 99 of the track, measured up from the bottom.
		fireEvent.pointerMove(track, { clientY: 97 })

		const dimmed = cellRects(container).map(
			(cell) => cell.getAttribute('class')?.includes(CHART_RECEDE) ?? false,
		)

		expect(dimmed).toEqual([true, true, false, false])
	})
})

describe('the range legend under quantile binning, continued', () => {
	const cells = (values: number[]) =>
		values.map((n, i) => ({ day: `D${Math.floor(i / 3)}`, hour: `H${i % 3}`, n }))

	it('spans the data extent, not an explicit colorDomain', () => {
		// `colorDomain` applies to linear binning. Quantile bins cut the data, so a
		// wider domain would squeeze every class into a corner of the bar.
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Load"
				width={400}
				data={cells([10, 12, 18, 20])}
				series={[
					{
						xKey: 'hour',
						yKey: 'day',
						colorKey: 'n',
						colorRange: ['#fff', '#aaa', '#555', '#000'],
						colorDomain: [0, 100],
						binning: 'quantile',
					},
				]}
			/>,
		)

		const track = getSlot(container, 'heatmap-range-track')

		expect(track).toHaveAttribute('aria-valuemin', '10')

		expect(track).toHaveAttribute('aria-valuemax', '20')
	})

	it('steps down from the top class to the class of a tied value', () => {
		// The quantiles are 1, 5, and 5. Each tied value keeps one class, so the
		// class edges are 5 and 9.
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Load"
				width={400}
				data={cells([1, 1, 1, 5, 5, 5, 5, 9, 9])}
				series={[
					{
						xKey: 'hour',
						yKey: 'day',
						colorKey: 'n',
						colorRange: ['#fff', '#aaa', '#555', '#000'],
						bins: 4,
						binning: 'quantile',
					},
				]}
			/>,
		)

		const track = getSlot(container, 'heatmap-range-track')

		act(() => track.focus())

		fireEvent.keyDown(track, { key: 'End' })

		fireEvent.keyDown(track, { key: 'ArrowDown' })

		expect(track).toHaveAttribute('aria-valuetext', '5–9')
	})

	it('reads the lowest class at rest, and an arrow from rest lands on it', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Load"
				width={400}
				data={cells([0, 45, 90])}
				series={[
					{ xKey: 'hour', yKey: 'day', colorKey: 'n', colorRange: ['#fff', '#888', '#000'] },
				]}
			/>,
		)

		const track = getSlot(container, 'heatmap-range-track')

		// At rest the slider sits at its min, so it names the class of the min.
		expect(track).toHaveAttribute('aria-valuenow', '0')

		expect(track).toHaveAttribute('aria-valuetext', '0–30')

		// A click focuses the track with no probe. The first arrow wakes the probe
		// where the slider sits, so it cannot skip the lowest class. A click shows
		// no ring, so the test sets `:focus-visible` to no match itself. jsdom
		// matches it after a Tab press that an earlier test in the worker leaves as
		// the last key, and the focus then wakes the probe.
		const matches = Element.prototype.matches

		vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
			this: Element,
			selector: string,
		) {
			return selector === ':focus-visible' ? false : matches.call(this, selector)
		})

		act(() => track.focus())

		fireEvent.keyDown(track, { key: 'ArrowUp' })

		expect(track).toHaveAttribute('aria-valuetext', '0–30')

		fireEvent.keyDown(track, { key: 'ArrowUp' })

		expect(track).toHaveAttribute('aria-valuetext', '30–60')
	})

	it('leaves a key chord with Ctrl, Meta, or Alt to the browser', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Load"
				width={400}
				data={cells([1, 1, 1, 5, 5, 5, 5, 9, 9])}
				series={[
					{
						xKey: 'hour',
						yKey: 'day',
						colorKey: 'n',
						colorRange: ['#fff', '#aaa', '#555', '#000'],
						binning: 'quantile',
					},
				]}
			/>,
		)

		const track = getSlot(container, 'heatmap-range-track')

		act(() => track.focus())

		const before = track.getAttribute('aria-valuetext')

		// The browser's own history and scroll keys. A claimed chord would move the
		// probe and could block the browser.
		for (const modifier of ['ctrlKey', 'metaKey', 'altKey'] as const) {
			for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']) {
				expect(fireEvent.keyDown(track, { key, [modifier]: true })).toBe(true)
			}
		}

		expect(track.getAttribute('aria-valuetext')).toBe(before)

		// Shift stays a plain press.
		expect(fireEvent.keyDown(track, { key: 'End', shiftKey: true })).toBe(false)
	})
})

describe('HeatmapChart keyboard navigation', () => {
	// Distinct labels and values, so each readout names one cell.
	const GRID = [
		{ day: 'Mon', hour: 'Early', commits: 11 },
		{ day: 'Mon', hour: 'Late', commits: 22 },
		{ day: 'Tue', hour: 'Early', commits: 33 },
		{ day: 'Tue', hour: 'Late', commits: 44 },
	]

	/** The open readout's text, or `null` while it is shut. */
	const readout = (container: HTMLElement) =>
		bySlot(container, 'tooltip-content')?.textContent ?? null

	it('makes the plot one tab stop whose arrows rove the cells', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={GRID} series={SERIES} width={400} />,
		)

		const plot = getSlot(container, 'chart-plot')

		expect(plot).toHaveAttribute('tabindex', '0')

		// Focus alone reads nothing. The first arrow reads the top-left cell.
		expect(readout(container)).toBeNull()

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(readout(container)).toBe('Early11Mon')

		// Left and right move along the columns, up and down along the rows.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(readout(container)).toBe('Late22Mon')

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(readout(container)).toBe('Late44Tue')

		fireEvent.keyDown(plot, { key: 'ArrowLeft' })

		expect(readout(container)).toBe('Early33Tue')

		fireEvent.keyDown(plot, { key: 'ArrowUp' })

		expect(readout(container)).toBe('Early11Mon')

		// Home and End jump along the row.
		fireEvent.keyDown(plot, { key: 'End' })

		expect(readout(container)).toBe('Late22Mon')

		fireEvent.keyDown(plot, { key: 'Escape' })

		expect(readout(container)).toBeNull()
	})

	it('speaks the one cell that an arrow key moves the cursor onto', async () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={GRID} series={SERIES} width={400} />,
		)

		const plot = getSlot(container, 'chart-plot')

		// The stop is a row-major cell index, so the text names one cell and not
		// the column of the readout.
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		await expectAnnouncement('Early, Mon: 11')

		expect(liveRegion()?.textContent).toBe('Early, Mon: 11')

		// A cell past the first row still speaks.
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		await expectAnnouncement('Early, Tue: 33')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('Late, Tue: 44')
	})

	it('marks the keyboard cell on the range legend', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={GRID} series={SERIES} width={400} />,
		)

		expect(bySlot(container, 'heatmap-range-arrow')).toBeNull()

		fireEvent.keyDown(getSlot(container, 'chart-plot'), { key: 'ArrowRight' })

		expect(bySlot(container, 'heatmap-range-arrow')).not.toBeNull()
	})

	it('reads a no-data cell as an em-dash', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={GRID.slice(0, 3)} series={SERIES} width={400} />,
		)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'End' })

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(readout(container)).toBe('Late—Tue')
	})

	it('keys the readout with the chart swatch, a no-data cell in a text color it can paint', () => {
		const { container } = renderUI(
			<HeatmapChart aria-label="Commits" data={GRID.slice(0, 3)} series={SERIES} width={400} />,
		)

		const plot = getSlot(container, 'chart-plot')

		const swatch = () => getSlot(getSlot(container, 'tooltip-content'), 'swatch')

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		// A datum inks its cell fill inline on `currentColor`.
		expect(swatch().style.color).not.toBe('')

		fireEvent.keyDown(plot, { key: 'End' })

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		// An HTML span paints no SVG `fill-*` class, so the no-data key takes a
		// `text-*` class on `currentColor`.
		const empty = swatch()

		expect(empty.className).not.toMatch(/\bfill-/)

		expect(empty.className).toMatch(/\btext-zinc-/)

		expect(empty.style.color).toBe('')
	})

	it('offers no tab stop without a tooltip or at the spark tier', () => {
		const off = renderUI(
			<HeatmapChart aria-label="Commits" data={GRID} series={SERIES} width={400} tooltip={false} />,
		)

		expect(getSlot(off.container, 'chart-plot')).not.toHaveAttribute('tabindex')

		const spark = renderUI(
			<HeatmapChart aria-label="Commits" data={GRID} series={SERIES} width={120} />,
		)

		expect(getSlot(spark.container, 'chart-plot')).not.toHaveAttribute('tabindex')
	})
})

describe('HeatmapChart default ratio', () => {
	/** A grid of `rows` × `cols` cells, each with a value. */
	const grid = (rows: number, cols: number) =>
		Array.from({ length: rows * cols }, (_, index) => ({
			day: `R${Math.floor(index / cols)}`,
			hour: `C${index % cols}`,
			commits: index,
		}))

	/** The height the drawing takes at 400 px wide, with no rail beside it. */
	const drawnHeight = (rows: number, cols: number) => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={grid(rows, cols)}
				series={SERIES}
				width={400}
				legend={false}
			/>,
		)

		return {
			height: Number(getSlot(container, 'chart-plot').querySelector('svg')?.getAttribute('height')),
			tier: getSlot(container, 'chart').getAttribute('data-tier'),
		}
	}

	it('fits the frame to the grid inside the bounds', () => {
		// 24 columns over 7 rows is a ratio of about 3.4, inside the bounds.
		expect(drawnHeight(7, 24).height).toBe(Math.round(400 / (24 / 7)))
	})

	it('caps a wide grid at a ratio of 4, so one row draws as a chart and not a spark strip', () => {
		const wide = drawnHeight(1, 24)

		expect(wide.height).toBe(100)

		expect(wide.tier).not.toBe('spark')
	})

	it('floors a tall grid at a ratio of 1/2', () => {
		expect(drawnHeight(24, 1).height).toBe(800)
	})

	it('keeps an explicit aspectRatio outside the bounds', () => {
		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={grid(1, 24)}
				series={SERIES}
				width={400}
				legend={false}
				aspectRatio={8}
			/>,
		)

		expect(getSlot(container, 'chart-plot').querySelector('svg')).toHaveAttribute('height', '50')
	})

	it('takes the 16/9 ratio of the panel inside the fullscreen dialog', () => {
		// A grid of 8 columns over 7 rows fits a ratio of about 1.14, taller than
		// the 16/9 panel, so the copy in the dialog takes the ratio of the panel.
		const { container } = renderUI(
			<ChartFullscreenContext value={true}>
				<HeatmapChart
					aria-label="Commits"
					data={grid(7, 8)}
					series={SERIES}
					width={400}
					legend={false}
				/>
			</ChartFullscreenContext>,
		)

		expect(getSlot(container, 'chart-plot').querySelector('svg')).toHaveAttribute(
			'height',
			String(Math.round(400 / (16 / 9))),
		)
	})
})
