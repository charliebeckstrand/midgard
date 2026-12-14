import { describe, expect, it, vi } from 'vitest'
import type { ChartContextMenuOptions, ChartHeaderActionsProps } from '../../modules/chart'
import {
	AreaChart,
	BarChart,
	BubbleChart,
	ChartHeaderActions,
	ChoroplethChart,
	ComboChart,
	DonutChart,
	HeatmapChart,
	LineChart,
	PieChart,
	ScatterChart,
	SeatChart,
} from '../../modules/chart'
import { HeaderActions } from '../../primitives/header'
import { fireEvent, getSlot, noop, present, renderUI, screen, within } from '../helpers'
import { serverMarkup } from '../helpers/hydrate'
import { FIXTURE_GEOJSON } from '../helpers/map-geography'

/** A chart element, as `ChartHeaderActions` takes it. */
type ChartElement = ChartHeaderActionsProps['chart']

type Row = { quarter: string; revenue: number; x: number; size: number }

const ROWS: Row[] = [
	{ quarter: 'Q1', revenue: 10, x: 1, size: 3 },
	{ quarter: 'Q2', revenue: 20, x: 2, size: 5 },
]

type Cell = { day: string; hour: string; commits: number }

const CELLS: Cell[] = [
	{ day: 'Mon', hour: '9', commits: 1 },
	{ day: 'Tue', hour: '9', commits: 5 },
]

type Region = { region: string; pop: number }

const REGIONS: Region[] = [
	{ region: 'A', pop: 10 },
	{ region: 'B', pop: 50 },
]

/** Each kind of chart, with its data or with none. */
function charts(full: boolean, contextMenu?: ChartContextMenuOptions): [string, ChartElement][] {
	const rows = full ? ROWS : []

	const props = { title: 'Revenue', 'aria-label': 'Revenue', contextMenu }

	const cartesian = [{ xKey: 'quarter', yKey: 'revenue' }] as const

	return Object.entries({
		AreaChart: <AreaChart {...props} data={rows} series={[...cartesian]} />,
		BarChart: <BarChart {...props} data={rows} series={[...cartesian]} />,
		LineChart: <LineChart {...props} data={rows} series={[...cartesian]} />,
		ComboChart: <ComboChart {...props} data={rows} series={[{ ...cartesian[0], type: 'bar' }]} />,
		PieChart: <PieChart {...props} data={rows} series={[...cartesian]} />,
		DonutChart: <DonutChart {...props} data={rows} series={[...cartesian]} />,
		ScatterChart: <ScatterChart {...props} data={rows} series={[{ xKey: 'x', yKey: 'revenue' }]} />,
		BubbleChart: (
			<BubbleChart
				{...props}
				data={rows}
				series={[{ xKey: 'x', yKey: 'revenue', sizeKey: 'size' }]}
			/>
		),
		HeatmapChart: (
			<HeatmapChart
				{...props}
				data={full ? CELLS : []}
				series={[{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: ['#fff', '#000'] }]}
			/>
		),
		ChoroplethChart: (
			<ChoroplethChart
				{...props}
				geography={FIXTURE_GEOJSON}
				data={full ? REGIONS : []}
				series={[{ regionKey: 'region', valueKey: 'pop', colorRange: ['#fff', '#000'] }]}
			/>
		),
		SeatChart: (
			<SeatChart
				{...props}
				groups={full ? [{ seats: 3, color: 'blue', label: 'Blue' }] : []}
				height={200}
			/>
		),
	})
}

/** The buttons in a header row, in order: the slot of each, and whether it is disabled. */
function buttons(root: ParentNode): string[] {
	return [
		...root.querySelectorAll('[data-slot="chart-view-data"], [data-slot="chart-menu-button"]'),
	].map((node) => {
		const button = node instanceof HTMLButtonElement ? node : node.querySelector('button')

		return `${node.getAttribute('data-slot')}${button?.getAttribute('aria-disabled') === 'true' ? ' (disabled)' : ''}`
	})
}

/** A box whose header row draws the buttons of the chart. */
function box(chart: ChartElement) {
	return (
		<HeaderActions slotted>
			<header>
				<ChartHeaderActions chart={chart} />
			</header>

			<div data-testid="content">{chart}</div>
		</HeaderActions>
	)
}

/** The buttons in the header row after the mount, when the chart gives them its menu. */
function chartButtons(chart: ChartElement): string[] {
	const { container, unmount } = renderUI(box(chart))

	const row = buttons(present(container.querySelector('header'), 'header'))

	// The header row draws the buttons, so the chart draws no copy of its own.
	expect(buttons(screen.getByTestId('content'))).toEqual([])

	unmount()

	return row
}

/** The buttons in the header row of the server render, from the props of the chart. */
function serverButtons(chart: ChartElement): string[] {
	return buttons(present(serverMarkup(box(chart)).querySelector('header'), 'header'))
}

// Before the mount, the buttons come from the props of the chart element, with
// the rules of the chart menu and of the readout of the chart. After the
// mount, they come from the menu that the chart gives. Each test compares the
// two.
describe('ChartHeaderActions', () => {
	it.each(charts(true, { button: true }))('draws the buttons of a %s with data', (_, chart) => {
		const server = serverButtons(chart)

		expect(server).toEqual(['chart-view-data', 'chart-menu-button'])

		expect(server).toEqual(chartButtons(chart))
	})

	it.each(charts(false, { button: true }))(
		'draws no View data for a %s with no data',
		(_, chart) => {
			const server = serverButtons(chart)

			expect(server).toEqual(['chart-menu-button'])

			expect(server).toEqual(chartButtons(chart))
		},
	)

	const drillItems = vi.fn(({ index }: { index: number | null }) =>
		index === null ? [] : [{ key: 'drill', label: `Drill ${index}`, onAction: noop }],
	)

	it.each<[string, ChartContextMenuOptions | boolean | undefined, string[]]>([
		['the default menu', undefined, ['chart-view-data']],
		['the menu on', true, ['chart-view-data']],
		['a menu button', { button: true }, ['chart-view-data', 'chart-menu-button']],
		['the menu off', false, []],
		// No entries, so the chart shows no menu button.
		['no default items and no items', { button: true, defaultItems: false }, []],
		[
			'function items that give nothing for no mark',
			{ button: true, defaultItems: false, items: drillItems },
			[],
		],
		[
			'a custom View data item',
			{ defaultItems: false, items: [{ key: 'view-data', label: 'Table', onAction: noop }] },
			['chart-view-data'],
		],
		[
			'a disabled custom View data item',
			{
				defaultItems: false,
				items: [{ key: 'view-data', label: 'Table', onAction: noop, disabled: true }],
			},
			['chart-view-data (disabled)'],
		],
		[
			'a View data item with no action',
			{ button: true, defaultItems: false, items: [{ key: 'view-data', label: 'Table' }] },
			['chart-menu-button'],
		],
		[
			'a View data item that replaces the default',
			{ items: [{ key: 'view-data', label: 'Table', onAction: noop }] },
			['chart-view-data'],
		],
		[
			'a View data item with no action that replaces the default',
			{ items: [{ key: 'view-data', label: 'Table' }] },
			[],
		],
	])('draws the buttons of the chart for %s', (_, contextMenu, expected) => {
		const chart = (
			<BarChart
				title="Revenue"
				aria-label="Revenue"
				data={ROWS}
				contextMenu={contextMenu}
				series={[{ xKey: 'quarter', yKey: 'revenue' }]}
			/>
		)

		const server = serverButtons(chart)

		expect(server).toEqual(expected)

		expect(server).toEqual(chartButtons(chart))
	})

	it('runs the action of a View data item that replaces the default from the header button', () => {
		const onTable = vi.fn()

		const { container } = renderUI(
			box(
				<BarChart
					title="Revenue"
					aria-label="Revenue"
					data={ROWS}
					contextMenu={{ items: [{ key: 'view-data', label: 'Table', onAction: onTable }] }}
					series={[{ xKey: 'quarter', yKey: 'revenue' }]}
				/>,
			),
		)

		const slot = getSlot(container, 'chart-view-data')

		fireEvent.click(
			slot instanceof HTMLButtonElement ? slot : present(slot.querySelector('button'), 'button'),
		)

		expect(onTable).toHaveBeenCalledOnce()

		expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
	})

	it('opens the data dialog of the chart from the header button', () => {
		const { container } = renderUI(
			box(
				<BarChart
					title="Revenue"
					aria-label="Revenue"
					data={ROWS}
					series={[{ xKey: 'quarter', yKey: 'revenue' }]}
				/>,
			),
		)

		const header = present(container.querySelector('header'), 'header')

		fireEvent.click(within(header).getByRole('button', { name: 'View data for Revenue' }))

		expect(screen.getByRole('dialog')).toBeInTheDocument()
	})

	it('keeps the buttons inert until the chart gives its menu', () => {
		const chart = (
			<BarChart
				title="Revenue"
				aria-label="Revenue"
				data={ROWS}
				contextMenu={{ button: true }}
				series={[{ xKey: 'quarter', yKey: 'revenue' }]}
			/>
		)

		// A box that holds its content back draws the buttons with no chart to act on.
		const { container } = renderUI(
			<HeaderActions slotted>
				<header>
					<ChartHeaderActions chart={chart} />
				</header>
			</HeaderActions>,
		)

		expect(getSlot(container, 'chart-header-actions')).toHaveAttribute('inert')

		const mounted = renderUI(box(chart))

		expect(getSlot(mounted.container, 'chart-header-actions')).not.toHaveAttribute('inert')
	})

	it('names View data after the chart title', () => {
		const markup = serverMarkup(
			<ChartHeaderActions
				chart={
					<BarChart
						title="Revenue"
						aria-label="Revenue"
						data={ROWS}
						series={[{ xKey: 'quarter', yKey: 'revenue' }]}
					/>
				}
			/>,
		)

		expect(getSlot(markup, 'chart-view-data')).toHaveAttribute(
			'aria-label',
			'View data for Revenue',
		)
	})

	it('marks its own fullscreen as the chart does', () => {
		const markup = serverMarkup(
			<ChartHeaderActions
				chart={
					<BarChart
						aria-label="Revenue"
						data={ROWS}
						contextMenu={{ button: true }}
						series={[{ xKey: 'quarter', yKey: 'revenue' }]}
					/>
				}
			/>,
		)

		expect(markup.querySelector('[data-own-fullscreen]')).not.toBeNull()
	})
})
