import { describe, expect, it, vi } from 'vitest'
import type { ChoroplethChartProps, ChoroplethChartSeries } from '../../modules/chart'
import { ChoroplethChart } from '../../modules/chart'
import { binEmphasisId } from '../../modules/map'
import { LocaleProvider } from '../../providers/locale'
import { formatFraction } from '../../utilities/format-number'
import {
	allBySlot,
	allRegions,
	bySlot,
	fireEvent,
	getSlot,
	renderUI,
	screen,
	waitFor,
	within,
} from '../helpers'
import { FIXTURE_GEOJSON } from '../helpers/map-geography'
import { renderNavigable } from '../helpers/map-navigable'
import { CLICK } from '../helpers/press'

type Row = { region: string; pop: number }

const ROWS: Row[] = [
	{ region: 'A', pop: 0 },
	{ region: 'B', pop: 50 },
	{ region: 'C', pop: 100 },
]

const RANGE = ['#dbeafe', '#1e3a8a']

/** The one series of most cases: it joins a row by `region` and shades it by `pop`. */
const SERIES: ChoroplethChartSeries<Row> = {
	regionKey: 'region',
	valueKey: 'pop',
	colorRange: RANGE,
}

const readFill = (el?: Element) => el?.getAttribute('fill')

/** A chart of {@link ROWS} with {@link SERIES}. `extra` replaces or adds props. */
function chart(extra?: Partial<ChoroplethChartProps<Row>>) {
	return (
		<ChoroplethChart
			aria-label="Population"
			geography={FIXTURE_GEOJSON}
			data={ROWS}
			series={[SERIES]}
			width={400}
			{...extra}
		/>
	)
}

/** The text of each body cell of the data table. */
function tableCells(container: HTMLElement): (string | null)[] {
	return [...(bySlot(container, 'map-table')?.querySelectorAll('tbody td') ?? [])].map(
		(cell) => cell.textContent,
	)
}

/** Gives the range track a box 20 px wide and 99 px high, and returns the track. */
function stubTrack(container: HTMLElement): HTMLElement {
	const track = getSlot(container, 'map-range-track')

	track.getBoundingClientRect = () =>
		({ left: 0, top: 0, width: 20, height: 99, right: 20, bottom: 99, x: 0, y: 0 }) as DOMRect

	return track
}

describe('ChoroplethChart', () => {
	it('shades regions from the series colorRange, joined by regionKey / valueKey', () => {
		const { container } = renderUI(chart({ series: [{ ...SERIES, colorName: 'Population' }] }))

		const regions = allRegions(container)

		expect(regions).toHaveLength(3)

		// The scale reaches the regions as fill attributes; low and high differ.
		expect(readFill(regions[0])).toBeTruthy()

		expect(readFill(regions[2])).toBeTruthy()

		expect(readFill(regions[0])).not.toBe(readFill(regions[2]))

		// colorName → the data table's value-column header.
		expect(bySlot(container, 'map-table')?.querySelector('thead th')?.textContent).toBe(
			'Population',
		)
	})

	it('reads each region its own value in the table, not the bin range it colors in', () => {
		const { container } = renderUI(chart({ series: [{ ...SERIES, colorName: 'Population' }] }))

		const cells = tableCells(container)

		// A region reads its own total (its bin only drives the color): 0 / 50 / 100,
		// never the bucket range string a `format(lo)–format(hi)` bin label would emit.
		expect(cells).toEqual(expect.arrayContaining(['0', '50', '100']))

		expect(cells.some((text) => text?.includes('–'))).toBe(false)
	})

	it('defaults its legend to the right', () => {
		const { container } = renderUI(chart())

		// Beside the plot: the reserved side-panel column.
		expect(bySlot(container, 'map-legend-box')?.parentElement?.getAttribute('class')).toContain(
			'@lg:grid-cols-[[plot]_minmax(0,1fr)_var(--map-rail)]',
		)
	})

	it('renders the continuous range scale bar under legend="range"', () => {
		const { container } = renderUI(chart({ legend: 'range' }))

		expect(bySlot(container, 'map-range-legend')).not.toBeNull()

		expect(allBySlot(container, 'map-legend-item')).toHaveLength(0)

		expect(bySlot(container, 'map-range-track')?.getAttribute('style')).toContain('--range-ramp')
	})

	it('reports a region click, with its id and feature index', () => {
		const onRegionClick = vi.fn()

		const { container } = renderUI(chart({ onRegionClick }))

		const [, beta] = allRegions(container)

		fireEvent.click(beta as Element)

		expect(onRegionClick).toHaveBeenCalledWith('B', 1, CLICK)
	})

	it('rings the selected region, the pick that a click reports', () => {
		const { container } = renderUI(chart({ selectedRegions: ['B'] }))

		const [, beta] = allRegions(container)

		expect(getSlot(container, 'map-region-selected').getAttribute('d')).toBe(
			beta?.getAttribute('d'),
		)
	})

	it('reports the bins that its legend switches off', () => {
		const onHiddenItemsChange = vi.fn()

		const { container } = renderUI(chart({ onHiddenItemsChange }))

		// The legend lists the bins high to low, so its first entry is the top bin.
		const [top] = allBySlot(container, 'map-legend-item')

		fireEvent.click(top as Element)

		expect(onHiddenItemsChange).toHaveBeenLastCalledWith(new Set([binEmphasisId(RANGE.length - 1)]))
	})

	it('hides the bins of a controlled set', () => {
		const { container } = renderUI(
			chart({ hiddenItems: new Set([binEmphasisId(RANGE.length - 1)]) }),
		)

		const [top] = allBySlot(container, 'map-legend-item')

		expect(top).toBeUnpressed()
	})

	it('pulses the regions while the values load, and not once they are in', () => {
		const { container, rerender } = renderUI(chart({ data: [], loading: true }))

		const paint = () => bySlot(container, 'map-regions')?.getAttribute('class') ?? ''

		// The prop reaches the map: its region layer pulses, with a standing dim
		// under reduced motion.
		expect(paint()).toContain('motion-safe:animate-pulse')

		expect(paint()).toContain('motion-reduce:opacity-50')

		rerender(chart())

		expect(paint()).not.toContain('animate-pulse')
	})

	it('draws the data-less map with no series', () => {
		const { container } = renderUI(chart({ series: [] }))

		const regions = allRegions(container)

		expect(regions).toHaveLength(3)

		// No series is no scale, so every region takes the one neutral fill.
		expect(new Set(regions.map(readFill)).size).toBe(1)

		// And the rows do not reach the map: they carry no join key without a
		// series, so this is the union's data-less branch and it publishes no
		// table, what MapPlat itself draws for a geography with no data. The
		// props cast this call site used to carry let the rows through instead,
		// which put out a headerless table of region names against empty value
		// cells; the branch is what stops it.
		expect(bySlot(container, 'map-table')).toBeNull()

		// The plot keeps its accessible name either way.
		expect(bySlot(container, 'map-plot')?.getAttribute('aria-label')).toBe('Population')
	})
})

/** Right-clicks the choropleth's root to open its context menu. */
function openMenu(container: HTMLElement): void {
	const root = bySlot(container, 'choropleth')

	if (!root) throw new Error('no choropleth root')

	fireEvent.contextMenu(root)
}

describe('ChoroplethChart context menu', () => {
	it('offers the chart family’s default actions on a right-click', () => {
		const { container } = renderUI(
			chart({ title: 'Population by region', series: [{ ...SERIES, colorName: 'Population' }] }),
		)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()

		openMenu(container)

		// Image actions, plus the data actions the input-row readout backs.
		expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
			'Fullscreen',
			'View data',
			'Copy data',
			'Download PNG',
			'Download JPG',
			'Download CSV',
		])
	})

	it('merges custom items and can hide the defaults', () => {
		const onInspect = vi.fn()

		const { container } = renderUI(
			chart({
				contextMenu: {
					items: [{ key: 'inspect', label: 'Inspect', onAction: onInspect }],
					insert: 'replace',
				},
			}),
		)

		openMenu(container)

		expect(screen.getByRole('menuitem', { name: 'Inspect' })).toBeInTheDocument()

		expect(screen.queryByRole('menuitem', { name: 'Download CSV' })).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole('menuitem', { name: 'Inspect' }))

		expect(onInspect).toHaveBeenCalledOnce()
	})

	it('targets the row of the right-clicked region in data order', () => {
		const items = vi.fn(() => [])

		// Data order differs from feature order (A, B, C), and Gamma has no row.
		const data = [
			{ region: 'B', pop: 50 },
			{ region: 'A', pop: 0 },
		]

		const { container } = renderUI(chart({ data, contextMenu: { items } }))

		const [alpha, , gamma] = allRegions(container)

		if (!alpha || !gamma) throw new Error('no region paths')

		fireEvent.contextMenu(alpha)

		expect(items).toHaveBeenLastCalledWith({ index: 1, series: null, label: 'A' })

		fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })

		fireEvent.contextMenu(gamma)

		expect(items).toHaveBeenLastCalledWith({ index: null, series: null, label: null })
	})

	it('targets the last place of a row that is in the data two times', () => {
		const items = vi.fn(() => [])

		const row = { region: 'A', pop: 50 }

		const { container } = renderUI(
			chart({ data: [row, { region: 'B', pop: 0 }, row], contextMenu: { items } }),
		)

		const [alpha] = allRegions(container)

		if (!alpha) throw new Error('no region path')

		fireEvent.contextMenu(alpha)

		// The map joins a region to its last row.
		expect(items).toHaveBeenLastCalledWith({ index: 2, series: null, label: 'A' })
	})

	it('targets the row of the region under the keyboard cursor', () => {
		const items = vi.fn(() => [])

		const { plot } = renderNavigable(chart({ contextMenu: { items } }))

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.contextMenu(plot)

		expect(items).toHaveBeenLastCalledWith({ index: 1, series: null, label: 'B' })
	})

	it('opens a live fullscreen copy that does not nest a second menu', async () => {
		const { container } = renderUI(chart({ title: 'Population by region' }))

		openMenu(container)

		fireEvent.click(screen.getByRole('menuitem', { name: 'Fullscreen' }))

		const dialog = screen.getByRole('dialog')

		// The dialog focuses Close as it arrives.
		await waitFor(() => expect(within(dialog).getByRole('button', { name: 'Close' })).toHaveFocus())

		// The re-mounted copy renders bare: its own root carries no context menu, so
		// a right-click within it opens nothing.
		const inner = dialog.querySelector<HTMLElement>('[data-slot="choropleth"]')

		expect(inner).not.toBeNull()

		if (inner) fireEvent.contextMenu(inner)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('leaves the native menu with contextMenu={false}', () => {
		const { container } = renderUI(chart({ contextMenu: false }))

		openMenu(container)

		expect(screen.queryByRole('menu')).not.toBeInTheDocument()
	})

	it('takes no tab stop with contextMenu={false} where the map has nothing else to output', () => {
		const { container } = renderUI(chart({ contextMenu: false, tooltip: false }))

		// With no menu there is no region to name, so a keyboard cursor would answer nothing.
		expect(getSlot(container, 'map-plot')).not.toHaveAttribute('tabindex')
	})
})

describe('the default value format', () => {
	it('formats the table with the chart family default, the same as the CSV', () => {
		const { container } = renderUI(
			<ChoroplethChart
				aria-label="Population"
				geography={FIXTURE_GEOJSON}
				width={400}
				data={[
					{ region: 'A', pop: 1234.5 },
					{ region: 'B', pop: 50 },
					{ region: 'C', pop: 100 },
				]}
				series={[{ regionKey: 'region', valueKey: 'pop', colorRange: ['#fff', '#000'] }]}
			/>,
		)

		const cells = tableCells(container)

		expect(cells).toContain(formatFraction(1234.5))
	})
})

describe('the range legend under quantile binning', () => {
	it('emphasizes the class the host assigns the probed value to', () => {
		// Quantile binning puts the threshold at 2, so a probe at 50 falls in the
		// upper class with 2 and 100. Equal intervals over 1–100 put it with 1 and 2.
		const { container } = renderUI(
			<ChoroplethChart
				aria-label="Population"
				geography={FIXTURE_GEOJSON}
				width={400}
				legend="range"
				data={[
					{ region: 'A', pop: 1 },
					{ region: 'B', pop: 2 },
					{ region: 'C', pop: 100 },
				]}
				series={[
					{
						regionKey: 'region',
						valueKey: 'pop',
						colorRange: ['#fff', '#000'],
						binning: 'quantile',
					},
				]}
			/>,
		)

		const track = stubTrack(container)

		// Value 50 sits at (50 − 1) / 99 of the track, measured up from the bottom.
		fireEvent.pointerMove(track, { clientY: 50 })

		expect(bySlot(container, 'map-regions-lit')?.querySelectorAll('path')).toHaveLength(2)
	})
})

describe('the range legend probe', () => {
	it('outlines the regions the probe holds lit, so the pale end of the ramp reads', () => {
		// The dim fades the other regions toward the surface. A lit region at the
		// light end of the ramp then has their color, so it needs the outline.
		const { container } = renderUI(
			<ChoroplethChart
				aria-label="Population"
				geography={FIXTURE_GEOJSON}
				width={400}
				legend="range"
				data={[
					{ region: 'A', pop: 1 },
					{ region: 'B', pop: 2 },
					{ region: 'C', pop: 100 },
				]}
				series={[{ regionKey: 'region', valueKey: 'pop', colorRange: ['#fff', '#000'] }]}
			/>,
		)

		const track = stubTrack(container)

		// Value 1 sits at the bottom of the track, in the lowest class with 2.
		fireEvent.pointerMove(track, { clientY: 99 })

		const outlines = bySlot(container, 'map-regions-emphasized')

		expect(outlines?.querySelectorAll('path')).toHaveLength(2)

		expect(outlines?.getAttribute('fill')).toBe('none')

		// The outline parts from the fill, not the surface: the white low stop takes
		// the dark outline in both modes.
		for (const path of outlines?.querySelectorAll('path') ?? []) {
			expect(path.getAttribute('class')).toBe('stroke-zinc-900')
		}

		// Value 100 sits at the top, in the class of the black high stop, which
		// takes the white outline in both modes.
		fireEvent.pointerMove(track, { clientY: 0 })

		const high = bySlot(container, 'map-regions-emphasized')?.querySelectorAll('path')

		expect(high).toHaveLength(1)

		expect(high?.[0]?.getAttribute('class')).toBe('stroke-white')

		fireEvent.pointerLeave(track)

		expect(bySlot(container, 'map-regions-emphasized')).toBeNull()
	})
	it('clears the emphasis when the legend unmounts mid-probe', () => {
		// A removed bar gets no pointerleave, so only its unmount can clear the probe.
		const chart = (legend: 'range' | false) => (
			<ChoroplethChart
				aria-label="Population"
				geography={FIXTURE_GEOJSON}
				width={400}
				legend={legend}
				data={[
					{ region: 'A', pop: 1 },
					{ region: 'B', pop: 2 },
					{ region: 'C', pop: 100 },
				]}
				series={[{ regionKey: 'region', valueKey: 'pop', colorRange: ['#fff', '#000'] }]}
			/>
		)

		const { container, rerender } = renderUI(chart('range'))

		const track = stubTrack(container)

		fireEvent.pointerMove(track, { clientY: 99 })

		expect(bySlot(container, 'map-regions-emphasized')).not.toBeNull()

		rerender(chart(false))

		expect(bySlot(container, 'map-range-track')).toBeNull()

		expect(bySlot(container, 'map-regions-emphasized')).toBeNull()
	})
})

describe('the range legend domain under quantile binning', () => {
	it('spans the data extent, not an explicit colorDomain', () => {
		const { container } = renderUI(
			<ChoroplethChart
				aria-label="Population"
				geography={FIXTURE_GEOJSON}
				width={400}
				legend="range"
				data={[
					{ region: 'A', pop: 10 },
					{ region: 'B', pop: 15 },
					{ region: 'C', pop: 20 },
				]}
				series={[
					{
						regionKey: 'region',
						valueKey: 'pop',
						colorRange: ['#fff', '#000'],
						colorDomain: [0, 100],
						binning: 'quantile',
					},
				]}
			/>,
		)

		const track = getSlot(container, 'map-range-track')

		expect(track).toHaveAttribute('aria-valuemin', '10')

		expect(track).toHaveAttribute('aria-valuemax', '20')
	})
})

describe('ChoroplethChart value domain', () => {
	function fills(rows: Row[]) {
		const { container, unmount } = renderUI(
			<ChoroplethChart
				aria-label="Population"
				geography={FIXTURE_GEOJSON}
				data={rows}
				series={[{ regionKey: 'region', valueKey: 'pop', colorRange: ['#dbeafe', '#1e3a8a'] }]}
				width={400}
			/>,
		)

		const out = allRegions(container).map((region) => region.getAttribute('fill'))

		unmount()

		return out
	}

	it.for<[string, Row[]]>([
		// A total row names no region, so it must not stretch the scale.
		[
			'ignores a row whose id names no region on the map',
			[...ROWS, { region: 'TOTAL', pop: 10_000 }],
		],
		// Region A joins its last row, so the replaced row must not stretch the scale.
		[
			'ignores an earlier row that a later row with the same id replaces',
			[{ region: 'A', pop: 10_000 }, ...ROWS],
		],
	])('%s', ([, extended]) => {
		expect(fills(extended)).toEqual(fills(ROWS))
	})

	it('draws one class when every region has the same value, as quantile binning does', () => {
		const flat = (binning: 'linear' | 'quantile') => {
			const { container, unmount } = renderUI(
				<ChoroplethChart
					aria-label="Population"
					geography={FIXTURE_GEOJSON}
					data={[
						{ region: 'A', pop: 5 },
						{ region: 'B', pop: 5 },
					]}
					series={[
						{ regionKey: 'region', valueKey: 'pop', colorRange: ['#fff', '#888', '#000'], binning },
					]}
					width={400}
				/>,
			)

			const out = {
				items: allBySlot(container, 'map-legend-item').map((item) => item.textContent),
				fills: allRegions(container).map((region) => region.getAttribute('fill')),
			}

			unmount()

			return out
		}

		// Three classes of one value would list "5" three times.
		expect(flat('linear').items).not.toEqual(['5', '5', '5'])

		expect(flat('linear')).toEqual(flat('quantile'))
	})
})

describe('under a LocaleProvider', () => {
	it('writes the default values in the ambient locale', () => {
		const { container } = renderUI(
			<LocaleProvider locale="de-DE">
				<ChoroplethChart
					aria-label="Population"
					geography={FIXTURE_GEOJSON}
					width={400}
					data={[
						{ region: 'A', pop: 1234.5 },
						{ region: 'B', pop: 50 },
						{ region: 'C', pop: 100 },
					]}
					series={[{ regionKey: 'region', valueKey: 'pop', colorRange: ['#fff', '#000'] }]}
				/>
			</LocaleProvider>,
		)

		const cells = tableCells(container)

		expect(cells).toContain('1.234,5')
	})
})
