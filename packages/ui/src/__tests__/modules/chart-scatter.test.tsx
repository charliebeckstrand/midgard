import { describe, expect, it, vi } from 'vitest'
import { BubbleChart } from '../../modules/chart/bubble-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import {
	act,
	allBySlot,
	bySlot,
	expectAnnouncement,
	fireEvent,
	getSlot,
	present,
	renderUI,
	setupUser,
} from '../helpers'
import { axisLabels } from '../helpers/axis-labels'
import { CLICK } from '../helpers/press'
import { CHART_RECEDE } from '../helpers/recede'

type Stop = { distance: unknown; dwell: unknown; weight?: unknown; city?: unknown }

const STOPS: Stop[] = [
	{ distance: 12, dwell: 34, weight: 4 },
	{ distance: 48, dwell: 18, weight: 16 },
	{ distance: 30, dwell: 25, weight: 9 },
]

/** The one Dwell series over `STOPS`. */
const DWELL = [{ xKey: 'distance', yKey: 'dwell', yName: 'Dwell' }] as const

/** The Dwell series and a Weight series over `STOPS`. */
const DWELL_WEIGHT = [...DWELL, { xKey: 'distance', yKey: 'weight', yName: 'Weight' }] as const

/** A ScatterChart of the Dwell series over `STOPS`, 480 px wide. A case gives only the props that it changes. */
function scatter(props?: Partial<Parameters<typeof ScatterChart<Stop>>[0]>) {
	return (
		<ScatterChart
			aria-label="Dwell against distance"
			data={STOPS}
			width={480}
			series={[...DWELL]}
			{...props}
		/>
	)
}

function points(container: HTMLElement): SVGCircleElement[] {
	return [...container.querySelectorAll<SVGCircleElement>('[data-slot="chart-scatter-point"]')]
}

/** The `d` of every disc layer of the plain series, where every disc is one `M` subfigure. */
function discsPath(container: HTMLElement): string {
	return allBySlot(container, 'chart-scatter-discs')
		.map((layer) => layer.getAttribute('d') ?? '')
		.join(' ')
}

/** How many discs a plain series drew: one `M` command opens each. */
function discCount(container: HTMLElement): number {
	return discsPath(container).match(/M/g)?.length ?? 0
}

/**
 * The client point of a point of the drawing. jsdom lays out no box, so the
 * hit layer reads a client point as an offset from the plot origin.
 */
function clientAt(hit: Element, x: number, y: number) {
	return { clientX: x - Number(hit.getAttribute('x')), clientY: y - Number(hit.getAttribute('y')) }
}

/** Clicks the hit layer at a point of the drawing. */
function clickAt(container: HTMLElement, x: number, y: number) {
	const hit = getSlot(container, 'chart-hit')

	fireEvent.click(hit, clientAt(hit, x, y))
}

describe('ScatterChart', () => {
	it('draws one disc per parseable row and drops junk rows, never the scale', () => {
		const ragged: Stop[] = [
			...STOPS,
			{ distance: 'twelve', dwell: 30 },
			{ distance: 61, dwell: undefined },
			{ distance: Number.NaN, dwell: 5 },
		]

		const { container } = renderUI(scatter({ data: ragged }))

		expect(discCount(container)).toBe(3)

		// Numeric ticks line both axes.
		expect(bySlot(container, 'chart-axis-y')).not.toBeNull()

		expect(bySlot(container, 'chart-axis-x')).not.toBeNull()
	})

	it('drops a point whose y is null, and does not plot it at 0', () => {
		const { container } = renderUI(
			<ScatterChart
				aria-label="Scatter"
				data={[
					{ x: 1, y: 5 },
					{ x: 2, y: null },
					{ x: 3, y: 7 },
				]}
				series={[{ xKey: 'x', yKey: 'y' }]}
				width={400}
				height={200}
			/>,
		)

		expect(discCount(container)).toBe(2)
	})

	it('survives duplicate points and joins them in the readout', () => {
		const doubled: Stop[] = [
			{ distance: 10, dwell: 5 },
			{ distance: 10, dwell: 5 },
			{ distance: 10, dwell: 9 },
		]

		const { container } = renderUI(scatter({ 'aria-label': 'Duplicates', data: doubled }))

		expect(discCount(container)).toBe(3)

		// One unique-x column carries all three values, coincident ones included.
		expect(bySlot(container, 'chart-table')?.textContent).toContain('5, 5, 9')
	})

	it('names each point beside its own value in the tooltip and the data table', async () => {
		const { container } = renderUI(
			scatter({
				data: [
					{ distance: 10, dwell: 5, city: 'Akron' },
					{ distance: 10, dwell: 9, city: 'Lima' },
					{ distance: 20, dwell: 7, city: ' ' },
					{ distance: 30, dwell: 8, city: null },
				],
				series: [{ ...DWELL[0], nameKey: 'city' }],
			}),
		)

		const cells = [...container.querySelectorAll('[data-slot="chart-table"] td')].slice(1)

		// The points that share an x share a cell. A blank name and a null name leave the value alone.
		expect(cells.map((cell) => cell.textContent)).toEqual(['Akron: 5, Lima: 9', '7', '8'])

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(getSlot(document.body, 'chart-tooltip-row').textContent).toContain('Akron: 5, Lima: 9')

		// The cursor speaks its one point, and the name leads.
		await expectAnnouncement(/^Akron, 10, Dwell: 5\s*$/)

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement(/^20, Dwell: 7\s*$/)
	})

	it('holds up against wide magnitude ranges and a lone point', () => {
		const wide: Stop[] = [
			{ distance: 0.002, dwell: 1 },
			{ distance: 480000, dwell: 900000 },
		]

		const spread = renderUI(scatter({ 'aria-label': 'Wide', data: wide }))

		// Both discs plot on finite coordinates: a wide magnitude range never
		// leaks a `NaN` into the path that would blank the whole series.
		expect(discCount(spread.container)).toBe(2)

		expect(discsPath(spread.container)).not.toContain('NaN')

		const lone = renderUI(scatter({ 'aria-label': 'Lone', data: [{ distance: 5, dwell: 5 }] }))

		expect(discCount(lone.container)).toBe(1)

		expect(discsPath(lone.container)).not.toContain('NaN')
	})

	it('keeps the legend of a switched-off series when the other series drops', () => {
		const { container, rerender } = renderUI(scatter({ series: [...DWELL_WEIGHT] }))

		const [dwell] = allBySlot(container, 'chart-legend-item')

		fireEvent.click(present(dwell, 'the Dwell entry'))

		rerender(scatter())

		// The one series left is off, so its switch stays to bring the discs back.
		expect(allBySlot(container, 'chart-legend-item').map((el) => el.textContent)).toEqual(['Dwell'])
	})

	it('budgets the legend row of a switched-off lone series, as a forced legend does', () => {
		// At 480 px and 5/2, the legend row moves the plot from the standard tier to
		// the compact tier, so the tier shows that the frame budgets the row.
		const forced = renderUI(scatter({ legend: true, aspectRatio: '5/2' }))

		const tier = getSlot(forced.container, 'chart').getAttribute('data-tier')

		forced.unmount()

		const { container, rerender } = renderUI(
			scatter({ series: [...DWELL_WEIGHT], aspectRatio: '5/2' }),
		)

		fireEvent.click(present(allBySlot(container, 'chart-legend-item')[0], 'the Dwell entry'))

		rerender(scatter({ aspectRatio: '5/2' }))

		expect(getSlot(container, 'chart').getAttribute('data-tier')).toBe(tier)
	})

	it('toggles a series off through the legend', async () => {
		const user = setupUser()

		const { container } = renderUI(
			scatter({ 'aria-label': 'Two series', series: [...DWELL_WEIGHT] }),
		)

		expect(allBySlot(container, 'chart-scatter-series')).toHaveLength(2)

		await user.click(
			container.querySelectorAll('button[data-slot="chart-legend-item"]')[1] as Element,
		)

		expect(allBySlot(container, 'chart-scatter-series')).toHaveLength(1)
	})

	it('inks a square legend swatch inline for a raw series and through the class for a slot', () => {
		const { container } = renderUI(
			<ScatterChart
				aria-label="Two series"
				data={STOPS}
				width={480}
				series={[
					{ xKey: 'distance', yKey: 'dwell', yName: 'Dwell', color: '#e11d48' },
					{ xKey: 'distance', yKey: 'weight', yName: 'Weight', color: 'blue' },
				]}
			/>,
		)

		const swatches = [
			...(bySlot(container, 'chart-legend')?.querySelectorAll('[data-slot="swatch"]') ?? []),
		]

		const [raw, slot] = swatches

		// A disc has no stroke to mirror, so each series keys with a square.
		expect(swatches.map((swatch) => swatch.getAttribute('data-shape'))).toEqual([
			'square',
			'square',
		])

		// The raw swatch inks inline and takes no slot class; the slot swatch is the
		// other way round.
		expect(raw?.getAttribute('style')).toContain('color')

		expect(raw?.getAttribute('class') ?? '').not.toContain('text-blue-600')

		expect(slot?.getAttribute('class')).toContain('text-blue-600')

		expect(slot?.getAttribute('style')).toBeNull()
	})

	it('anchors the first and last x-axis labels inward so the corner labels stay clear', () => {
		const { container } = renderUI(
			scatter({ axes: { x: { format: (value: number) => `${value} mi` } } }),
		)

		const labels = [...(bySlot(container, 'chart-axis-x') as Element).querySelectorAll('text')]

		expect(labels.length).toBeGreaterThan(2)

		// The floor tick reads rightward off the value gutter, the ceiling tick
		// leftward off the frame edge, the interior ticks centered under their marks.
		expect(labels[0]).toHaveAttribute('text-anchor', 'start')

		expect(labels.at(-1)).toHaveAttribute('text-anchor', 'end')

		for (const label of labels.slice(1, -1)) {
			expect(label).toHaveAttribute('text-anchor', 'middle')
		}
	})

	it('walks the unique x columns from the keyboard, formatted per axis', () => {
		const { container } = renderUI(
			scatter({ axes: { x: { format: (value: number) => `${value} mi` } } }),
		)

		const plot = getSlot(container, 'chart-plot')

		act(() => plot.focus())

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		const tip = bySlot(container, 'tooltip-content')

		// The first column is the smallest x, however the rows arrived.
		expect(tip?.textContent).toContain('12 mi')

		expect(tip?.textContent).toContain('34')
	})

	it('recedes the other series while the keyboard cursor reads a point', () => {
		const { container } = renderUI(
			scatter({ 'aria-label': 'Two series', series: [...DWELL_WEIGHT] }),
		)

		const plot = getSlot(container, 'chart-plot')

		const receded = () =>
			allBySlot(container, 'chart-scatter-discs').map(
				(discs) => discs.getAttribute('class')?.includes(CHART_RECEDE) ?? false,
			)

		act(() => plot.focus())

		// The first arrow enters on the Dwell point of the first column, so Weight recedes.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(receded()).toEqual([false, true])

		// The Weight point sits lower in that column, so the down arrow reads it.
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(receded()).toEqual([true, false])

		// Escape drops the emphasis with the readout.
		fireEvent.keyDown(plot, { key: 'Escape' })

		expect(receded()).toEqual([false, false])
	})

	it('holds the selected points lit, and recedes the rest', () => {
		const { container } = renderUI(
			scatter({
				'aria-label': 'Two series',
				series: [...DWELL_WEIGHT],
				selectedPoints: [{ series: 0, datum: 0 }],
			}),
		)

		// Each plain series recedes, and the selected point draws again over its
		// series. The Weight point of the same row is a point of its own, so it
		// stays receded.
		expect(
			allBySlot(container, 'chart-scatter-discs').every((layer) =>
				layer.getAttribute('class')?.includes(CHART_RECEDE),
			),
		).toBe(true)

		const spots = allBySlot(container, 'chart-scatter-series').map(
			(series) => series.querySelectorAll('[data-slot="chart-scatter-point"]').length,
		)

		expect(spots).toEqual([1, 0])
	})

	it('recedes a selected point whose series a legend entry does not light', () => {
		const { container } = renderUI(
			scatter({
				'aria-label': 'Two series',
				series: [...DWELL_WEIGHT],
				selectedPoints: [{ series: 0, datum: 0 }],
			}),
		)

		fireEvent.pointerEnter(allBySlot(container, 'chart-legend-item')[1] as Element)

		const spots = allBySlot(container, 'chart-scatter-series').map(
			(series) => series.querySelectorAll('[data-slot="chart-scatter-point"]').length,
		)

		// The Weight entry lights no selected point, so the Dwell point recedes too.
		expect(spots).toEqual([0, 0])
	})

	it('lights no pointed disc while a selection is held', () => {
		const { container } = renderUI(
			scatter({
				'aria-label': 'Two series',
				series: [...DWELL_WEIGHT],
				selectedPoints: [{ series: 1, datum: 0 }],
			}),
		)

		const hit = getSlot(container, 'chart-hit')

		// The first Dwell disc opens at its inline-start edge, a radius left of its center.
		const [left, y] = (discsPath(container).match(/M([\d.]+) ([\d.]+)/) ?? []).slice(1).map(Number)

		fireEvent.pointerOver(hit, { ...clientAt(hit, (left ?? 0) + 3, y ?? 0), pointerType: 'mouse' })

		const spots = allBySlot(container, 'chart-scatter-series').map(
			(series) => series.querySelectorAll('[data-slot="chart-scatter-point"]').length,
		)

		expect(spots).toEqual([0, 1])
	})

	it('lights the selected animated disc alone, keyed on its series and row', () => {
		const { container } = renderUI(
			scatter({
				'aria-label': 'Two series',
				series: [...DWELL_WEIGHT],
				animate: true,
				selectedPoints: [{ series: 1, datum: 2 }],
			}),
		)

		const lit = allBySlot(container, 'chart-scatter-series').map((series) =>
			Array.from(series.querySelectorAll('[data-slot="chart-scatter-point"]')).map(
				(disc) => !(disc.parentElement?.getAttribute('class') ?? '').includes(CHART_RECEDE),
			),
		)

		expect(lit).toEqual([
			[false, false, false],
			[false, false, true],
		])
	})

	it('selects a point by its row in data, after a row that does not parse', () => {
		const { container } = renderUI(
			scatter({
				data: [{ distance: 'n/a', dwell: 1 }, ...STOPS],
				animate: true,
				selectedPoints: [{ series: 0, datum: 2 }],
			}),
		)

		// Row 2 is the second drawn point, because row 0 draws no disc.
		const lit = points(container).map(
			(disc) => !(disc.parentElement?.getAttribute('class') ?? '').includes(CHART_RECEDE),
		)

		expect(lit).toEqual([false, true, false])
	})

	it('selects nothing for points that draw no disc', () => {
		const { container } = renderUI(
			scatter({
				'aria-label': 'Two series',
				series: [...DWELL_WEIGHT],
				hiddenItems: new Set(['distance:weight']),
				selectedPoints: [
					{ series: 1, datum: 0 },
					{ series: 0, datum: 9 },
				],
			}),
		)

		expect(
			allBySlot(container, 'chart-scatter-discs').some((layer) =>
				layer.getAttribute('class')?.includes(CHART_RECEDE),
			),
		).toBe(false)

		expect(points(container)).toHaveLength(0)
	})

	it('recedes the animated discs of the other series with the recede class', () => {
		const { container } = renderUI(
			scatter({ 'aria-label': 'Two series', series: [...DWELL_WEIGHT], animate: true }),
		)

		const plot = getSlot(container, 'chart-plot')

		// The discs of each series, and how many of them stay lit: a receded disc
		// takes the class on its wrapper.
		const discs = () =>
			allBySlot(container, 'chart-scatter-series').map((series) =>
				Array.from(series.querySelectorAll('[data-slot="chart-scatter-point"]')),
			)

		const lit = () =>
			discs().map(
				(list) =>
					list.filter(
						(disc) => !(disc.parentElement?.getAttribute('class') ?? '').includes(CHART_RECEDE),
					).length,
			)

		const counts = discs().map((list) => list.length)

		act(() => plot.focus())

		// The cursor reads a Dwell point, so each Dwell disc stays lit and each Weight disc recedes.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(lit()).toEqual([counts[0], 0])

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(lit()).toEqual([0, counts[1]])

		fireEvent.keyDown(plot, { key: 'Escape' })

		expect(lit()).toEqual(counts)
	})

	it('drops the pointed disc at once when the cloud lifts', () => {
		const { container } = renderUI(scatter({ 'aria-label': 'Stops' }))

		const hit = getSlot(container, 'chart-hit')

		// The first disc opens at its inline-start edge, a radius left of its center.
		const [left, y] = (discsPath(container).match(/M([\d.]+) ([\d.]+)/) ?? []).slice(1).map(Number)

		const at = { ...clientAt(hit, (left ?? 0) + 3, y ?? 0), pointerType: 'mouse' }

		fireEvent.pointerOver(hit, at)

		expect(points(container)).toHaveLength(1)

		fireEvent.pointerOut(hit, at)

		expect(getSlot(container, 'chart-scatter-discs').getAttribute('class')).not.toContain(
			CHART_RECEDE,
		)

		// The cloud is at full strength at once (CONVENTIONS §5.14), so no spot stays.
		expect(points(container)).toEqual([])
	})

	it('pins the readout to a click under trigger click, ignoring hover', () => {
		const { container } = renderUI(
			scatter({ crosshair: { snap: true }, tooltip: { trigger: 'click' } }),
		)

		const hit = bySlot(container, 'chart-hit') as Element

		// The hit layer reads as clickable.
		expect(hit.getAttribute('class')).toContain('cursor-pointer')

		// Movement no longer summons the readout under the click trigger.
		fireEvent.pointerMove(hit, { clientX: 240, clientY: 80 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// A click pins the snapped readout, and clicking the same column clears it.
		fireEvent.click(hit, { clientX: 240, clientY: 80 })

		expect(bySlot(container, 'tooltip-content')).not.toBeNull()

		fireEvent.click(hit, { clientX: 240, clientY: 80 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	// A scatter point is named by a pair (the series and the datum) and not by
	// one id, so it reports its own identity rather than the `(id, index)` a map
	// region carries.
	it('mounts the hit layer for a point-click report alone', () => {
		const onPointClick = vi.fn()

		const { container } = renderUI(scatter({ tooltip: false, onPointClick }))

		const hit = bySlot(container, 'chart-hit')

		// No tooltip and no crosshair: the report alone is what mounted this, and
		// it points the cursor so the discs read as clickable.
		expect(hit).not.toBeNull()

		expect(hit?.getAttribute('class')).toContain('cursor-pointer')
	})

	it('reports the data row index of the clicked point, also after a row that does not parse', () => {
		/** The row that a click at the right edge of the plot reports. */
		const clickedRow = vi.defineHelper((data: { x: number | string; y: number }[]) => {
			const onPointClick = vi.fn()

			const { container, unmount } = renderUI(
				<ScatterChart
					aria-label="Scatter"
					data={data}
					series={[{ xKey: 'x', yKey: 'y' }]}
					width={400}
					height={200}
					crosshair={{ snap: true }}
					onPointClick={onPointClick}
				/>,
			)

			// The snapped column at the right edge is x = 20.
			fireEvent.click(getSlot(container, 'chart-hit'), { clientX: 395, clientY: 20 })

			const [{ series, datum }] = onPointClick.mock.calls[0] as [{ series: number; datum: number }]

			expect(series).toBe(0)

			unmount()

			return data[datum]
		})

		const clean = [
			{ x: 10, y: 20 },
			{ x: 20, y: 30 },
		]

		expect(clickedRow(clean)).toEqual({ x: 20, y: 30 })

		// The first row does not parse, so the drawn point and the data row have different indices.
		expect(clickedRow([{ x: 'n/a', y: 1 }, ...clean])).toEqual({ x: 20, y: 30 })
	})

	it('dims the non-emphasized tooltip row when a legend entry is focused', () => {
		const { container } = renderUI(
			scatter({
				'aria-label': 'Two series',
				series: [...DWELL_WEIGHT],
				crosshair: { snap: true },
				tooltip: { trigger: 'click' },
			}),
		)

		// Pin the readout, then emphasize the first series by pointing its legend
		// entry (the pointer path sets emphasis directly, unlike focus, which rides
		// `:focus-visible`).
		fireEvent.click(bySlot(container, 'chart-hit') as Element, { clientX: 240, clientY: 80 })

		const items = allBySlot(container, 'chart-legend-item') as HTMLButtonElement[]

		fireEvent.pointerEnter(items[0] as Element)

		const rows = allBySlot(container, 'chart-tooltip-row')

		expect(rows).toHaveLength(2)

		// The emphasized series' row stays lit; the other dims, mirroring the discs.
		expect(rows[0]?.getAttribute('class') ?? '').not.toContain(CHART_RECEDE)

		expect(rows[1]?.getAttribute('class') ?? '').toContain(CHART_RECEDE)
	})
})

describe('BubbleChart', () => {
	it('sizes each disc by its measure and reads it beside the value', () => {
		const { container } = renderUI(
			<BubbleChart
				aria-label="Dwell against distance, sized by weight"
				data={STOPS}
				width={480}
				series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', yName: 'Dwell' }]}
			/>,
		)

		const radii = points(container).map((disc) => Number(disc.getAttribute('r')))

		expect(radii).toHaveLength(3)

		// weight 4 < 9 < 16 orders the radii, clamped inside the diameter range.
		const byWeight = [radii[0], radii[2], radii[1]] as number[]

		expect(byWeight[0]).toBeLessThan(byWeight[1] as number)

		expect(byWeight[1]).toBeLessThan(byWeight[2] as number)

		expect(Math.min(...radii)).toBeGreaterThanOrEqual(4)

		expect(Math.max(...radii)).toBeLessThanOrEqual(14)

		// The data table names the size measure beside each value.
		expect(bySlot(container, 'chart-table')?.textContent).toContain('34 (weight: 4)')
	})

	it('draws one size at one area across series', () => {
		const { container } = renderUI(
			<BubbleChart
				aria-label="Two sized series"
				data={[
					{ x: 1, a: 1, b: null, sa: 1, sb: null },
					{ x: 2, a: 2, b: null, sa: 10, sb: null },
					{ x: 3, a: null, b: 3, sa: null, sb: 10 },
					{ x: 4, a: null, b: 4, sa: null, sb: 100 },
				]}
				width={480}
				series={[
					{ xKey: 'x', yKey: 'a', sizeKey: 'sa' },
					{ xKey: 'x', yKey: 'b', sizeKey: 'sb' },
				]}
			/>,
		)

		const radii = points(container).map((disc) => Number(disc.getAttribute('r')))

		// Size 10 reads the same in both series, and size 100 takes the largest disc.
		expect(radii).toHaveLength(4)

		expect(radii[1]).toBeNear(radii[2] as number, 0.01)

		expect(radii[3]).toBeNear(14, 0.01)
	})

	it.each([true, false])('keeps each disc inside the frame (axes: %s)', (axes) => {
		const { container } = renderUI(
			<BubbleChart
				aria-label="Edge discs"
				data={[
					{ distance: 0, dwell: 0, weight: 10 },
					{ distance: 10, dwell: 10, weight: 10 },
					{ distance: 5, dwell: 5, weight: 1 },
				]}
				width={400}
				height={200}
				axes={axes}
				series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight' }]}
			/>,
		)

		for (const disc of points(container)) {
			const [cx, cy, r] = ['cx', 'cy', 'r'].map((name) => Number(disc.getAttribute(name))) as [
				number,
				number,
				number,
			]

			expect(cy - r).toBeGreaterThanOrEqual(0)

			expect(cx + r).toBeLessThanOrEqual(400)

			if (!axes) {
				expect(cx - r).toBeGreaterThanOrEqual(0)

				expect(cy + r).toBeLessThanOrEqual(200)
			}
		}
	})

	it('grows the largest disc with the frame unless the series sets a maxSize', () => {
		const chart = (maxSize?: number) => (
			<BubbleChart
				aria-label="Dwell against distance, sized by weight"
				data={STOPS}
				width={1200}
				height={600}
				series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', maxSize }]}
			/>
		)

		const { container, rerender } = renderUI(chart())

		// A tenth of the shorter side of the frame: 60 px across.
		expect(Math.max(...points(container).map((disc) => Number(disc.getAttribute('r'))))).toBe(30)

		rerender(chart(28))

		expect(Math.max(...points(container).map((disc) => Number(disc.getAttribute('r'))))).toBe(14)
	})

	it('draws the smallest disc for a series whose sizes all fail to parse', () => {
		const { container } = renderUI(
			<BubbleChart
				aria-label="Unsized"
				data={[
					{ distance: 12, dwell: 34, weight: null },
					{ distance: 48, dwell: 18, weight: null },
				]}
				width={480}
				series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', size: 20 }]}
			/>,
		)

		expect(points(container).map((disc) => Number(disc.getAttribute('r')))).toEqual([10, 10])
	})

	it('draws no disc for a negative size and keeps the point in the data table only', () => {
		const onPointClick = vi.fn()

		const { container } = renderUI(
			<BubbleChart
				aria-label="Dwell against distance, sized by weight"
				data={[
					{ distance: 12, dwell: 34, weight: 4 },
					{ distance: 30, dwell: 25, weight: -3 },
					{ distance: 48, dwell: 18, weight: 16 },
				]}
				width={480}
				series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', yName: 'Dwell' }]}
				onPointClick={onPointClick}
			/>,
		)

		const discs = points(container)

		expect(discs).toHaveLength(2)

		// The data table still reads the point that draws no disc.
		expect(bySlot(container, 'chart-table')?.textContent).toContain('25 (weight: -3)')

		// Both scales are linear, so the drawn discs place the point at x 30, y 25.
		const [low, high] = discs.map((disc) => ({
			x: Number(disc.getAttribute('cx')),
			y: Number(disc.getAttribute('cy')),
		})) as [{ x: number; y: number }, { x: number; y: number }]

		const x = low.x + ((30 - 12) / (48 - 12)) * (high.x - low.x)

		const y = low.y + ((25 - 34) / (18 - 34)) * (high.y - low.y)

		clickAt(container, x, y)

		expect(onPointClick).not.toHaveBeenCalled()

		// The keyboard steps from the column at 12 to the column at 48, past the point.
		const plot = getSlot(container, 'chart-plot')

		act(() => plot.focus())

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('48')
	})

	it('names the one point under the keyboard cursor in a shared column', async () => {
		const { container } = renderUI(
			<BubbleChart
				aria-label="Dwell against distance, sized by weight"
				data={[
					{ distance: 10, dwell: 5, weight: 2 },
					{ distance: 10, dwell: 9, weight: 30 },
					{ distance: 10, dwell: 1, weight: 4 },
				]}
				width={480}
				series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', yName: 'Dwell' }]}
			/>,
		)

		const plot = getSlot(container, 'chart-plot')

		// The first arrow lands on the first point. The value-axis arrows then step
		// the column in screen order, and each stop speaks its own point.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement(/^10, Dwell: 5 \(weight: 2\)\s*$/)

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		await expectAnnouncement(/^10, Dwell: 1 \(weight: 4\)\s*$/)

		fireEvent.keyDown(plot, { key: 'ArrowUp' })

		fireEvent.keyDown(plot, { key: 'ArrowUp' })

		await expectAnnouncement(/^10, Dwell: 9 \(weight: 30\)\s*$/)
	})

	it('reports the clicked disc by series and data row', () => {
		const onPointClick = vi.fn()

		const { container } = renderUI(
			<BubbleChart
				aria-label="Dwell against distance, sized by weight"
				data={STOPS}
				width={480}
				series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', yName: 'Dwell' }]}
				onPointClick={onPointClick}
			/>,
		)

		// The third row (distance 30) draws the third disc.
		const disc = points(container)[2] as SVGCircleElement

		clickAt(container, Number(disc.getAttribute('cx')), Number(disc.getAttribute('cy')))

		expect(onPointClick).toHaveBeenCalledWith({ series: 0, datum: 2 }, CLICK)
	})

	it.each([
		['a middle column', [{ distance: 0, dwell: 0, weight: 1 }]],
		['the first column', []],
	])('reads the disc of %s under the pointer, not the point of the nearest column', (_, before) => {
		// The wide disc at 50 reaches over the column of the small disc at 52.
		const { container } = renderUI(
			<BubbleChart
				aria-label="Dwell against distance"
				width={480}
				data={[
					...before,
					{ distance: 50, dwell: 50, weight: 100 },
					{ distance: 52, dwell: 90, weight: 1 },
					{ distance: 100, dwell: 100, weight: 1 },
				]}
				series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', yName: 'Dwell' }]}
			/>,
		)

		const wide = present(
			points(container).toSorted(
				(a, b) => Number(b.getAttribute('r')) - Number(a.getAttribute('r')),
			)[0],
			'the wide disc',
		)

		const hit = getSlot(container, 'chart-hit')

		// On the right half of the wide disc, past the center of the small one. A box
		// with no size maps a client point by its offset from the plot.
		fireEvent.pointerMove(hit, {
			clientX:
				Number(wide.getAttribute('cx')) +
				Number(wide.getAttribute('r')) * 0.8 -
				Number(hit.getAttribute('x')),
			clientY: Number(wide.getAttribute('cy')) - Number(hit.getAttribute('y')),
		})

		const text = getSlot(container, 'tooltip-content').textContent

		expect(text).toContain('50')

		expect(text).not.toContain('52')
	})

	it('keeps a prop that the scatter does not take off the plot region', () => {
		// `BubbleChart` hands every prop to the scatter, and the scatter takes no
		// `texture`. The frame picks the accessible name alone for its plot region.
		// The console guard fails the case when React warns of the prop.
		const { container } = renderUI(
			<BubbleChart
				aria-label="Dwell against distance, sized by weight"
				data={STOPS}
				width={480}
				// The type takes no `texture`, because a disc draws no texture tile.
				// @ts-expect-error: a JavaScript caller can still pass it.
				texture
				series={[{ xKey: 'distance', yKey: 'dwell', sizeKey: 'weight', yName: 'Dwell' }]}
				{...{ 'data-stray': 'leak' }}
			/>,
		)

		const plot = bySlot(container, 'chart-plot')

		expect(plot?.getAttribute('aria-label')).toBe('Dwell against distance, sized by weight')

		expect(plot).not.toHaveAttribute('data-stray')
	})
})

describe('the scatter tier budget', () => {
	const REVENUE = [
		{ spend: 1200, revenue: 12_000 },
		{ spend: 5200, revenue: 48_200 },
		{ spend: 3100, revenue: 30_500 },
	]

	it('writes the tick labels of both axes compactly in a narrow frame', () => {
		const chart = (width: number, priority?: 'x' | 'y') =>
			renderUI(
				<ScatterChart
					aria-label="Revenue against spend"
					data={REVENUE}
					width={width}
					height={240}
					axes={{ priority }}
					series={[{ xKey: 'spend', yKey: 'revenue', yName: 'Revenue' }]}
				/>,
			)

		// A narrow frame labels one axis, so each axis takes the labels in turn.
		for (const axis of ['x', 'y'] as const) {
			const narrow = chart(300, axis)

			const labels = axisLabels(narrow.container, `chart-axis-${axis}`)

			expect(labels.some((label) => label.endsWith('K'))).toBe(true)

			expect(labels.some((label) => label.includes(','))).toBe(false)

			// The readout keeps full precision.
			expect(bySlot(narrow.container, 'chart-table')?.textContent).toContain('48,200')

			narrow.unmount()
		}

		// A wide frame keeps the full format.
		const wide = chart(480)

		expect(axisLabels(wide.container, 'chart-axis-y').some((label) => label.includes(','))).toBe(
			true,
		)
	})

	it('draws fewer ticks in a short frame', () => {
		const ticks = (height: number, axis: 'x' | 'y') => {
			const { container, unmount } = renderUI(
				<ScatterChart
					aria-label="Revenue against spend"
					data={REVENUE}
					width={480}
					height={height}
					axes={{ priority: axis }}
					series={[{ xKey: 'spend', yKey: 'revenue', yName: 'Revenue' }]}
				/>,
			)

			const count = axisLabels(container, `chart-axis-${axis}`).length

			unmount()

			return count
		}

		// A short frame labels one axis. Without the x row, the y axis spans the
		// full height, so it reads fewer ticks only in a shorter frame.
		expect(ticks(100, 'y')).toBeLessThan(ticks(360, 'y'))

		expect(ticks(120, 'x')).toBeLessThan(ticks(360, 'x'))
	})
})

describe('scatter axis titles', () => {
	it('draws the x and y axis titles from their axes entries', () => {
		const { container } = renderUI(
			scatter({
				width: 560,
				height: 360,
				axes: { x: { title: 'Distance' }, y: { title: 'Dwell' } },
			}),
		)

		const titles = bySlot(container, 'chart-axis-titles')

		expect(titles?.textContent).toContain('Distance')

		expect(titles?.textContent).toContain('Dwell')

		// The y title rotates along the left gutter; the x title reads flat.
		const transforms = [...(titles?.querySelectorAll('text') ?? [])].map((node) => ({
			text: node.textContent,
			transform: node.getAttribute('transform') ?? '',
		}))

		expect(transforms.find((entry) => entry.text === 'Dwell')?.transform).toContain('rotate(-90')

		expect(transforms.find((entry) => entry.text === 'Distance')?.transform).not.toContain(
			'rotate(',
		)
	})

	it('sheds the titles at the spark tier', () => {
		const { container } = renderUI(
			scatter({ width: 120, height: 40, axes: { x: { title: 'Distance' } } }),
		)

		expect(bySlot(container, 'chart-axis-titles')).toBeNull()
	})
})

describe('the header reserve', () => {
	it('counts the title and subtitle against the plot, so a short titled frame reads spark', () => {
		// 200px at 16/9 is about 112px tall. The two header lines take 62px of it,
		// which leaves the plot under the 96px spark floor.
		const { container } = renderUI(scatter({ title: 'Dwell', subtitle: 'By distance', width: 200 }))

		expect(bySlot(container, 'chart')).toHaveAttribute('data-tier', 'spark')
	})
})
