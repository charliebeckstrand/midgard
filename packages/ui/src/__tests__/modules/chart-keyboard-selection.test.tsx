import { useState } from 'react'
import { describe, expect } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import type { HeatmapChartSeries } from '../../modules/chart/heatmap-chart'
import { HeatmapChart } from '../../modules/chart/heatmap-chart'
import { PieChart } from '../../modules/chart/pie-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { expectAnnouncement, fireEvent, getSlot, renderUI } from '../helpers'
import { it, onFakeClock } from '../helpers/fake-clock'

const WEEKS = [
	{ week: 'W1', a: 10 },
	{ week: 'W2', a: 30 },
]

const WEEK_SERIES = [{ xKey: 'week', yKey: 'a', yName: 'A' }] as const

/** A bar chart that toggles the category of each pick in its selection. */
function BarPicker({ echo = true }: { echo?: boolean }) {
	const [selected, setSelected] = useState<string[]>([])

	return (
		<BarChart
			aria-label="Signups"
			data={WEEKS}
			series={[...WEEK_SERIES]}
			width={400}
			selectedCategories={selected}
			onCategoryClick={(id) => {
				if (!echo) return

				setSelected((ids) => (ids.includes(id) ? ids.filter((held) => held !== id) : [...ids, id]))
			}}
		/>
	)
}

const SLICES = [
	{ label: 'North', value: 40 },
	{ label: 'South', value: 60 },
]

const SLICE_SERIES = [{ xKey: 'label', yKey: 'value', yName: 'Share' }] as const

/** A pie chart that holds the slice of the last pick. */
function PiePicker() {
	const [selected, setSelected] = useState<string[]>([])

	return (
		<PieChart
			aria-label="Share"
			data={SLICES}
			series={[...SLICE_SERIES]}
			width={400}
			selectedCategories={selected}
			onCategoryClick={(id) => setSelected((ids) => (ids.includes(id) ? [] : [id]))}
		/>
	)
}

const TRIPS = [
	{ km: 12, dwell: 34, load: 4 },
	{ km: 48, dwell: 18, load: 16 },
]

/** A scatter chart whose two series share each x column, and which toggles the point of each pick. */
function ScatterPicker() {
	const [selected, setSelected] = useState<{ series: number; datum: number }[]>([])

	return (
		<ScatterChart
			aria-label="Dwell and load against distance"
			data={TRIPS}
			series={[
				{ xKey: 'km', yKey: 'dwell', yName: 'Dwell' },
				{ xKey: 'km', yKey: 'load', yName: 'Load' },
			]}
			width={400}
			selectedPoints={selected}
			onPointClick={(at) =>
				setSelected((held) =>
					held.some((point) => point.series === at.series && point.datum === at.datum)
						? held.filter((point) => point.series !== at.series || point.datum !== at.datum)
						: [...held, at],
				)
			}
		/>
	)
}

type Cell = { day: string; hour: string; commits: number }

const GRID: Cell[] = [
	{ day: 'Mon', hour: 'Early', commits: 11 },
	{ day: 'Mon', hour: 'Late', commits: 22 },
]

const GRID_SERIES = [
	{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: ['#f7fee7', '#365314'] },
] satisfies [HeatmapChartSeries<Cell>]

/** A heatmap that holds the cell of the last pick. */
function HeatmapPicker() {
	const [selected, setSelected] = useState<{ x: string; y: string } | null>(null)

	return (
		<HeatmapChart
			aria-label="Commits"
			data={GRID}
			series={GRID_SERIES}
			width={400}
			selectedCell={selected}
			onCellClick={(cell) => setSelected((held) => (held?.x === cell.x ? null : cell))}
		/>
	)
}

/** The row headers of the hidden data table. */
const rowHeaders = (container: HTMLElement) =>
	Array.from(container.querySelectorAll('[data-slot="chart-table"] th[scope="row"]')).map(
		(cell) => cell.textContent,
	)

/**
 * The plot is `role="img"` over an `aria-hidden` drawing, so the selection
 * paint is not in the accessible output. The keyboard cursor therefore says
 * that a point is selected, and a pick that changes the selection speaks the
 * new state (WCAG 2.2 SC 4.1.2 and SC 4.1.3), as the map does.
 */
describe('chart keyboard selection', () => {
	// The first text of a new region waits for a frame and a delay.
	onFakeClock()

	it('speaks the new state after a pick selects or clears a category', async () => {
		const { container } = renderUI(<BarPicker />)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('W1, A: 10')

		fireEvent.keyDown(plot, { key: 'Enter' })

		await expectAnnouncement('W1, A: 10, selected')

		fireEvent.keyDown(plot, { key: 'Enter' })

		await expectAnnouncement('W1, A: 10, not selected')
	})

	it('says that a category is selected on a step onto it', async () => {
		const { container } = renderUI(<BarPicker />)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'Enter' })

		await expectAnnouncement('W1, A: 10, selected')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('W2, A: 30')

		fireEvent.keyDown(plot, { key: 'ArrowLeft' })

		await expectAnnouncement('W1, A: 10, selected')
	})

	it('speaks no state for a pick that the caller does not echo', async ({ clock }) => {
		const { container } = renderUI(<BarPicker echo={false} />)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('W1, A: 10')

		fireEvent.keyDown(plot, { key: 'Enter' })

		await clock.advance(1000)

		expect(document.body.textContent).not.toContain('selected')
	})

	it('names each selected row in the data table', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Signups"
				data={WEEKS}
				series={[...WEEK_SERIES]}
				width={400}
				selectedCategories={['W2']}
			/>,
		)

		expect(rowHeaders(container)).toEqual(['W1', 'W2, selected'])
	})

	it('speaks a pick on a pie slice and names its row', async () => {
		const { container } = renderUI(<PiePicker />)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'Enter' })

		await expectAnnouncement(/^North.*, selected$/)

		expect(rowHeaders(container)).toEqual(['North, selected', 'South'])

		fireEvent.keyDown(plot, { key: 'Enter' })

		await expectAnnouncement(/^North.*, not selected$/)
	})

	it('speaks a pick on a scatter point, and not on the point of another series in its column', async () => {
		const { container } = renderUI(<ScatterPicker />)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('12, Dwell: 34')

		fireEvent.keyDown(plot, { key: 'Enter' })

		await expectAnnouncement('12, Dwell: 34, selected')

		// The Load point shares the column and the row, and it is not selected.
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		await expectAnnouncement('12, Load: 4')

		fireEvent.keyDown(plot, { key: 'ArrowUp' })

		await expectAnnouncement('12, Dwell: 34, selected')
	})

	it('speaks a pick on a heatmap cell', async () => {
		const { container } = renderUI(<HeatmapPicker />)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		await expectAnnouncement('Early, Mon: 11')

		fireEvent.keyDown(plot, { key: 'Enter' })

		await expectAnnouncement('Early, Mon: 11, selected')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('Late, Mon: 22')
	})
})
