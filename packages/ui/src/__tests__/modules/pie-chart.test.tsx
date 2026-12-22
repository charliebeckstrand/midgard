import { describe, expect, it } from 'vitest'
import { ChartFullscreenContext } from '../../modules/chart/engine/context'
import { PieChart } from '../../modules/chart/pie-chart'
import { LocaleProvider } from '../../providers/locale'
import { allBySlot, bySlot, fireEvent, getSlot, present, renderUI } from '../helpers'
import { CHART_RECEDE } from '../helpers/recede'
import { stubElementFromPoint } from '../helpers/stub-element-from-point'

const DATA = [
	{ source: 'Search', visits: 60 },
	{ source: 'Direct', visits: 25 },
	{ source: 'Referral', visits: 15 },
]

function chart(extra?: Partial<Parameters<typeof PieChart<(typeof DATA)[number]>>[0]>) {
	return (
		<PieChart
			aria-label="Traffic by source"
			data={DATA}
			series={[{ xKey: 'source', yKey: 'visits' }]}
			width={300}
			height={200}
			{...extra}
		/>
	)
}

/** The text that a legend entry shows: the room that a readout holds is hidden. */
function legendEntryText(entry: Element) {
	const shown = entry.cloneNode(true) as Element

	for (const hidden of shown.querySelectorAll('[aria-hidden="true"]')) hidden.remove()

	return shown.textContent
}

describe('PieChart', () => {
	it('budgets the legend row of a switched-off lone slice, as a forced legend does', () => {
		// At 400 px and 2/1, the legend row moves the pie from the standard tier to
		// the compact tier, so the tier shows that the frame budgets the row.
		const box = { width: 400, height: undefined, aspectRatio: '2/1' } as const

		const forced = renderUI(chart({ ...box, data: DATA.slice(0, 1), legend: true }))

		const tier = getSlot(forced.container, 'chart').getAttribute('data-tier')

		forced.unmount()

		const { container, rerender } = renderUI(chart(box))

		fireEvent.click(getSlot(container, 'chart-legend-item'))

		rerender(chart({ ...box, data: DATA.slice(0, 1) }))

		expect(getSlot(container, 'chart').getAttribute('data-tier')).toBe(tier)
	})

	it('keeps the legend of a switched-off slice when the other rows drop', () => {
		const { container, rerender } = renderUI(chart())

		const [search] = allBySlot(container, 'chart-legend-item')

		fireEvent.click(present(search, 'the Search entry'))

		rerender(chart({ data: DATA.slice(0, 1) }))

		// The one slice left is off, so its switch stays to bring it back.
		expect(allBySlot(container, 'chart-legend-item').map(legendEntryText)).toEqual(['Search'])
	})

	it('draws one slice per positive row and names them all in the legend', () => {
		const { container } = renderUI(chart())

		expect(allBySlot(container, 'chart-slice')).toHaveLength(3)

		expect(allBySlot(container, 'chart-legend-item').map((el) => el.textContent)).toEqual([
			'Search',
			'Direct',
			'Referral',
		])
	})

	it('reports a slice click through onCategoryClick with its label and index', () => {
		const clicks: [string, number][] = []

		const { container } = renderUI(
			chart({ onCategoryClick: (category, index) => clicks.push([category, index]) }),
		)

		const slices = allBySlot(container, 'chart-slice')

		// The slices read as clickable, and clicking the second reports it.
		expect(slices[0]?.getAttribute('class')).toContain('cursor-pointer')

		fireEvent.click(slices[1] as Element)

		expect(clicks).toEqual([['Direct', 1]])
	})

	it('reports a slice click under the click trigger alongside the pinned readout', () => {
		const clicks: string[] = []

		const { container } = renderUI(
			chart({
				tooltip: { trigger: 'click' },
				onCategoryClick: (category) => clicks.push(category),
			}),
		)

		const [first] = allBySlot(container, 'chart-slice')

		// One gesture pins the readout AND reports the activation.
		fireEvent.click(first as Element)

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Search')

		expect(clicks).toEqual(['Search'])
	})

	it('does not recede the pie when a sliceless legend entry takes emphasis', () => {
		const { container } = renderUI(
			chart({
				data: [
					{ source: 'Search', visits: 60 },
					{ source: 'Direct', visits: 40 },
					{ source: 'Empty', visits: 0 },
				],
			}),
		)

		const items = allBySlot(container, 'chart-legend-item') as HTMLButtonElement[]

		// The zero row is still named in the legend but owns no slice; pointing its
		// entry (the pointer path sets emphasis directly, unlike focus, which rides
		// `:focus-visible`) must not dim the real slices: it would recede the whole
		// pie with nothing lifted against them.
		fireEvent.pointerEnter(items[2] as Element)

		const slices = allBySlot(container, 'chart-slice')

		expect(slices).toHaveLength(2)

		for (const slice of slices) {
			expect(slice.parentElement?.getAttribute('class') ?? '').not.toContain(CHART_RECEDE)
		}
	})

	it('holds the selected slices lit, and recedes the rest', () => {
		const { container } = renderUI(chart({ selectedCategories: ['Direct'] }))

		const dimmed = allBySlot(container, 'chart-slice').map((slice) =>
			slice.closest('g')?.getAttribute('class')?.includes(CHART_RECEDE),
		)

		expect(dimmed).toEqual([true, false, true])
	})

	it('dims no slice for a selection that holds only rows with no slice', () => {
		const dimmed = (selectedCategories: string[]) => {
			const { container, unmount } = renderUI(
				chart({ data: [...DATA, { source: 'Social', visits: 0 }], selectedCategories }),
			)

			const classes = allBySlot(container, 'chart-slice').map((slice) =>
				slice.closest('g')?.getAttribute('class')?.includes(CHART_RECEDE),
			)

			unmount()

			return classes
		}

		// Social draws no slice, so a selection of it alone lifts nothing and recedes nothing.
		expect(dimmed(['Social'])).toEqual([false, false, false])

		// With a drawn slice in the selection, that slice lights alone.
		expect(dimmed(['Social', 'Direct'])).toEqual([true, false, true])
	})

	it('keeps a slice color when a filter removes the other slices', () => {
		const categories = DATA.map((row) => row.source)

		const whole = renderUI(chart({ categories }))

		const directFill = allBySlot(whole.container, 'chart-slice')[1]?.getAttribute('class')

		whole.unmount()

		const { container } = renderUI(chart({ data: [DATA[1] as (typeof DATA)[number]], categories }))

		expect(allBySlot(container, 'chart-slice')[0]?.getAttribute('class')).toBe(directFill)
	})

	it('lifts every slice when the pointed slice leaves the data', () => {
		const { container, rerender } = renderUI(chart())

		const receded = () =>
			allBySlot(container, 'chart-slice').map(
				(slice) => slice.parentElement?.getAttribute('class')?.includes(CHART_RECEDE) ?? false,
			)

		// The pointer enters Referral, the third row, and the other slices recede.
		fireEvent.pointerEnter(allBySlot(container, 'chart-slice')[2] as Element)

		expect(receded()).toEqual([true, true, false])

		// The data drops to two rows under the still pointer, with no pointer leave.
		// The two slices leave no slice at its point.
		stubElementFromPoint(null)

		rerender(chart({ data: DATA.slice(0, 2) }))

		expect(receded()).toEqual([false, false])
	})

	it('reads the slice that new data brings under a resting pointer', () => {
		const { container, rerender } = renderUI(chart())

		const [first, second] = allBySlot(container, 'chart-slice')

		fireEvent.pointerMove(first as Element, { clientX: 5, clientY: 5 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Search')

		stubElementFromPoint(second as Element)

		rerender(chart({ data: DATA.map((row) => ({ ...row })) }))

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Direct')
	})

	it('closes a pinned readout when its slice leaves the data', () => {
		// The pointer rests on no slice of the new data.
		stubElementFromPoint(null)

		const { container, rerender } = renderUI(chart({ tooltip: { trigger: 'click' } }))

		fireEvent.click(allBySlot(container, 'chart-slice')[2] as Element)

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Referral')

		rerender(chart({ tooltip: { trigger: 'click' }, data: DATA.slice(0, 2) }))

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('recedes the other slices while the keyboard cursor reads a slice', () => {
		const { container } = renderUI(chart())

		const plot = getSlot(container, 'chart-plot')

		const receded = () =>
			allBySlot(container, 'chart-slice').map(
				(slice) => slice.parentElement?.getAttribute('class')?.includes(CHART_RECEDE) ?? false,
			)

		// The first arrow enters on the first slice, so the other slices recede.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(receded()).toEqual([false, true, true])

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(receded()).toEqual([true, false, true])

		// Escape drops the emphasis with the readout.
		fireEvent.keyDown(plot, { key: 'Escape' })

		expect(receded()).toEqual([false, false, false])
	})

	it('drops a keyboard cursor that a shorter data set leaves past its end', () => {
		const { container, rerender } = renderUI(chart())

		fireEvent.keyDown(getSlot(container, 'chart-plot'), { key: 'End' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Referral')

		rerender(chart({ data: DATA.slice(0, 2) }))

		// The readout closes or names a slice that still exists. It must not read
		// the bare value label with no category and no value.
		const tooltip = bySlot(container, 'tooltip-content')

		expect(tooltip === null || /Search|Direct/.test(tooltip.textContent ?? '')).toBe(true)
	})

	it('colors a slice by its label from colors, and keeps the palette for the rest', () => {
		const { container } = renderUI(
			chart({ colors: { Search: '#e11d48' }, legend: true, labels: { segment: true } }),
		)

		const [search, direct] = allBySlot(container, 'chart-slice')

		// A raw color fills inline and takes no slot fill class.
		expect(search).toHaveAttribute('fill', '#e11d48')

		expect(search?.getAttribute('class') ?? '').not.toContain('fill-')

		expect(direct).not.toHaveAttribute('fill')

		expect(direct?.getAttribute('class')).toBe(
			allBySlot(renderUI(chart()).container, 'chart-slice')[1]?.getAttribute('class'),
		)

		// The legend key and the segment label follow the slice.
		const [key] = allBySlot(container, 'chart-legend-item').map((item) =>
			item.querySelector('[data-slot="swatch"]'),
		)

		expect(key).toHaveStyle({ color: '#e11d48' })

		expect(allBySlot(container, 'chart-segment-label')[0]).toHaveAttribute('fill', 'white')

		fireEvent.pointerEnter(search as Element)

		const swatches = allBySlot(container, 'chart-tooltip-row').map((row) =>
			row.querySelector('[data-slot="swatch"]'),
		)

		expect(swatches[0]).toHaveStyle({ color: '#e11d48' })

		// The raw slice keeps its hue under forced colors, so its key keeps it too.
		expect(swatches[0]?.getAttribute('class')).toContain('forced-color-adjust-none')
	})

	it('keys the readout with the new color of a slice after colors changes', () => {
		const { container, rerender } = renderUI(chart({ colors: { Search: '#e11d48' } }))

		const swatch = () => {
			const slice = allBySlot(container, 'chart-slice')[0] as Element

			stubElementFromPoint(slice)

			fireEvent.pointerEnter(slice)

			return allBySlot(container, 'chart-tooltip-row')[0]?.querySelector('[data-slot="swatch"]')
		}

		expect(swatch()).toHaveStyle({ color: '#e11d48' })

		// The same data with a new map: the readout reads the new color.
		rerender(chart({ colors: { Search: '#2563eb' } }))

		expect(swatch()).toHaveStyle({ color: '#2563eb' })
	})

	it('takes the palette color for a label that names a member of the object prototype', () => {
		const { container } = renderUI(
			chart({ data: [{ source: 'constructor', visits: 10 }], colors: {} }),
		)

		const [slice] = allBySlot(container, 'chart-slice')

		expect(slice).not.toHaveAttribute('fill')

		expect(slice?.getAttribute('class')).toContain('fill-')
	})

	it('names the pointed slice in the tooltip', () => {
		const { container } = renderUI(chart())

		const [first] = allBySlot(container, 'chart-slice')

		fireEvent.pointerEnter(first as Element)

		const tooltip = bySlot(container, 'tooltip-content')

		expect(tooltip?.textContent).toContain('Search')

		expect(tooltip?.textContent).toContain('60')

		fireEvent.pointerLeave(bySlot(container, 'chart-slices') as Element)

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('pins a slice on click under trigger click, ignoring hover', () => {
		const { container } = renderUI(chart({ tooltip: { trigger: 'click' } }))

		const [first] = allBySlot(container, 'chart-slice')

		// The slice reads as clickable.
		expect((first as Element).getAttribute('class')).toContain('cursor-pointer')

		// Hovering no longer opens the readout.
		fireEvent.pointerEnter(first as Element)

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// A click pins the slice's readout.
		fireEvent.click(first as Element)

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Search')

		// A second click of the same slice dismisses it.
		fireEvent.click(first as Element)

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('backs each slice with a gapless hit wedge so the gap keeps the tooltip', () => {
		const { container } = renderUI(chart())

		const hits = allBySlot(container, 'chart-slice-hit')

		expect(hits).toHaveLength(3)

		// Gapless: the wedge runs to the frame center (150, 100) where the visible
		// slice stops short, so the channel between slices still reads as a slice.
		expect(hits[0]?.getAttribute('d')).toContain('L 150 100')

		// Pointing the hit layer (as a sweep across the gap would) still names
		// the slice instead of clearing the readout.
		fireEvent.pointerMove(hits[1] as Element, { clientX: 150, clientY: 60 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Direct')
	})

	it('keeps sliceless rows honest in the data table', () => {
		const withGap = [
			...DATA,
			{ source: 'Refunds', visits: -4 },
			{ source: 'Unknown', visits: Number.NaN },
		]

		const { container } = renderUI(chart({ data: withGap }))

		expect(allBySlot(container, 'chart-slice')).toHaveLength(3)

		const table = bySlot(container, 'chart-table')

		// A negative row keeps its true value; only a missing one dashes.
		expect(table?.textContent).toContain('Refunds')

		expect(table?.textContent).toContain('-4')

		expect(table?.textContent).toContain('—')
	})

	it('reads each slice share in the tooltip and table, re-shared as slices toggle', () => {
		const { container } = renderUI(chart())

		const cells = () =>
			[...getSlot(container, 'chart-table').querySelectorAll('tbody td')].map(
				(cell) => cell.textContent,
			)

		expect(cells()).toEqual(['60 (60%)', '25 (25%)', '15 (15%)'])

		fireEvent.pointerEnter(allBySlot(container, 'chart-slice')[0] as Element)

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('60 (60%)')

		fireEvent.pointerLeave(allBySlot(container, 'chart-slice')[0] as Element)

		// A slice toggled off keeps its value in the table but takes no share.
		fireEvent.click(allBySlot(container, 'chart-legend-item')[1] as Element)

		expect(cells()).toEqual(['60 (80%)', '25', '15 (20%)'])
	})

	it('never reads a positive slice as 0%', () => {
		const { container } = renderUI(
			chart({
				data: [
					{ source: 'Search', visits: 9000 },
					{ source: 'Direct', visits: 1 },
					{ source: 'Referral', visits: 999 },
				],
			}),
		)

		const cells = [...getSlot(container, 'chart-table').querySelectorAll('tbody td')].map(
			(cell) => cell.textContent,
		)

		// A share under one percent keeps one significant digit; the rest stay whole.
		expect(cells).toEqual(['9,000 (90%)', '1 (0.01%)', '999 (10%)'])
	})

	it('reads a null value as missing (an em-dash) in the data table, not as 0', () => {
		const { container } = renderUI(
			<PieChart
				aria-label="Traffic by source"
				data={[...DATA, { source: 'Unknown', visits: null as number | null }]}
				series={[{ xKey: 'source', yKey: 'visits' }]}
				width={300}
				height={200}
			/>,
		)

		const cells = [...getSlot(container, 'chart-table').querySelectorAll('td')].map(
			(cell) => cell.textContent,
		)

		expect(cells.at(-1)).toBe('—')
	})

	it('still renders the slices under animate, behind the sweep mask', () => {
		const { container } = renderUI(chart({ animate: true }))

		expect(allBySlot(container, 'chart-slice')).toHaveLength(3)

		// The reveal is one masking sweep stroke, not per-slice motion.
		expect(container.querySelector('mask circle')).not.toBeNull()

		expect(renderUI(chart()).container.querySelector('mask')).toBeNull()
	})

	it('labels segments with their percent share when asked', () => {
		const off = renderUI(chart())

		expect(allBySlot(off.container, 'chart-segment-label')).toHaveLength(0)

		const on = renderUI(chart({ labels: { segment: true } }))

		expect(allBySlot(on.container, 'chart-segment-label').map((el) => el.textContent)).toEqual([
			'60%',
			'25%',
			'15%',
		])
	})

	it('omits a segment label that will not fit its slice', () => {
		const withSliver = [...DATA, { source: 'Other', visits: 1 }]

		const { container } = renderUI(chart({ data: withSliver, labels: { segment: true } }))

		const texts = allBySlot(container, 'chart-segment-label').map((el) => el.textContent)

		expect(texts).not.toContain('1%')

		expect(texts.length).toBeGreaterThan(0)
	})

	it('keeps segment labels under animate', () => {
		const { container } = renderUI(chart({ labels: { segment: true }, animate: true }))

		expect(allBySlot(container, 'chart-segment-label')).toHaveLength(3)
	})

	it('names slices from the outside with leadered callouts', () => {
		// A 600 px frame gives each label column 120 px, room for every name whole.
		const { container } = renderUI(chart({ labels: { callouts: true }, width: 600 }))

		const texts = allBySlot(container, 'chart-callout-label').map((el) => el.textContent)

		expect(texts).toHaveLength(3)

		expect(texts).toContain('Search 60%')

		expect(texts).toContain('Referral 15%')

		// Each callout draws a leader out to its label.
		expect(allBySlot(container, 'chart-callout-leader')).toHaveLength(3)
	})

	it('fits the frame height to the callout band instead of leaving the default square empty', () => {
		// height/aspectRatio both unset: the frame takes the CSS reserve of the
		// callout band, and the drawing takes the same height. No text width enters
		// it. vMargin = 14 + 15 = 29, and each side takes 14 + 10 + 6 = 30 plus a
		// 120 px column, so height = 600 + 2*(29 - 150) = 358.
		const { container } = renderUI(
			chart({ height: undefined, width: 600, labels: { callouts: true } }),
		)

		expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 600 358')
	})

	it('draws a square pie with no callouts below 512 px, and the legend names the slices', () => {
		const { container } = renderUI(chart({ height: undefined, labels: { callouts: true } }))

		expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 300 300')

		// The two label columns fit from 480 px, but the callouts come only at a
		// step of the ladder of the chart widths.
		const between = renderUI(
			chart({ width: 511, height: undefined, labels: { callouts: true } }),
		).container

		expect(allBySlot(between, 'chart-callout-label')).toHaveLength(0)

		const step = renderUI(
			chart({ width: 512, height: undefined, labels: { callouts: true } }),
		).container

		expect(allBySlot(step, 'chart-callout-label').length).toBeGreaterThan(0)

		expect(allBySlot(container, 'chart-callout-label')).toHaveLength(0)

		expect(allBySlot(container, 'chart-legend-item').map((item) => item.textContent)).toEqual([
			'Search',
			'Direct',
			'Referral',
		])
	})

	it('keeps crowded callouts inside the SVG height', () => {
		const rows = [
			{ source: 'Main', visits: 200 },
			...Array.from({ length: 16 }, (_, index) => ({ source: `Tail ${index + 1}`, visits: 1 })),
		]

		const { container } = renderUI(
			chart({ data: rows, labels: { callouts: true }, width: 512, height: 200 }),
		)

		const height = Number(
			getSlot(container, 'chart-plot').querySelector('svg')?.getAttribute('height'),
		)

		const ys = allBySlot(container, 'chart-callout-label').map((label) =>
			Number(label.getAttribute('y')),
		)

		expect(ys.length).toBeGreaterThan(0)

		for (const y of ys) expect(y).toBeLessThanOrEqual(height)
	})

	it('fits the disc of a callout pie at the default size inside the frame width', () => {
		// A large middle slice between two slivers puts each mid-angle near the top
		// or the bottom, so no callout pulls far to the side.
		const rows = [
			{ source: 'Low', visits: 2 },
			{ source: 'Main', visits: 96 },
			{ source: 'High', visits: 2 },
		]

		const { container } = renderUI(
			chart({ data: rows, labels: { callouts: true }, width: 400, height: undefined }),
		)

		const width = Number(
			getSlot(container, 'chart-plot').querySelector('svg')?.getAttribute('width'),
		)

		// The gapless hit wedge of the first slice starts on the rim at the top.
		// Its move-to x is thus the center x, and its arc gives the radius.
		const d = allBySlot(container, 'chart-slice-hit')[0]?.getAttribute('d') ?? ''

		const radius = Number(d.match(/A ([\d.]+) /)?.[1])

		const cx = Number(d.match(/^M ([\d.]+) /)?.[1])

		expect(cx - radius).toBeGreaterThanOrEqual(0)

		expect(cx + radius).toBeLessThanOrEqual(width)
	})

	it('reserves the content-fit height from the box width so it holds before measure', () => {
		const { container } = renderUI(chart({ height: undefined }))

		// The affine content height is no CSS ratio, so there is no AspectRatio;
		// and the box reserves its height from its own width (the padding-box path,
		// `overflow-hidden`) rather than a fixed pixel height, so it holds from the
		// first paint instead of collapsing to zero. The reserved length itself is
		// a `max(min, calc(…))` jsdom drops, so its value is covered by the
		// `resolveFrameSizing` unit tests rather than read back here.
		expect(bySlot(container, 'aspect-ratio')).toBeNull()

		const box = bySlot(container, 'chart-plot')?.firstElementChild as HTMLElement

		expect(box.className).toContain('overflow-hidden')

		expect(box.style.height).toBe('')
	})

	it('lets an explicit aspectRatio win over the callout content-fit', () => {
		const { container } = renderUI(
			chart({ height: undefined, aspectRatio: 2, labels: { callouts: true } }),
		)

		expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 300 150')
	})

	it('keeps the ratio on the figure at each width with a bottom legend', () => {
		// Only a side legend moves the ratio of the figure behind `@sm`.
		const { container } = renderUI(chart({ height: undefined, aspectRatio: 2, legend: 'bottom' }))

		const figure = getSlot(container, 'chart-figure')

		expect(figure.style.aspectRatio).toBe('2 / 1')

		expect(figure.className).not.toContain('@sm:aspect-')
	})

	it('restricts the default pie to 16/9 inside the fullscreen dialog', () => {
		// On the page the default pie fits its own square footprint, which in the
		// fullscreen dialog overruns the 16/9 panel and renders clipped; the
		// re-mounted copy reads the fullscreen flag and takes the panel's ratio,
		// 300 / (16/9) ≈ 169, so it holds the panel's height instead.
		const page = renderUI(chart({ height: undefined }))

		expect(page.container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 300 300')

		const { container } = renderUI(
			<ChartFullscreenContext value={true}>{chart({ height: undefined })}</ChartFullscreenContext>,
		)

		expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 300 169')
	})

	it('lets an explicit aspectRatio win over the fullscreen default', () => {
		const { container } = renderUI(
			<ChartFullscreenContext value={true}>
				{chart({ height: undefined, aspectRatio: 2 })}
			</ChartFullscreenContext>,
		)

		expect(container.querySelector('svg')?.getAttribute('viewBox')).toBe('0 0 300 150')
	})
	it('sets the legend under the plot by default, above with legend="top"', () => {
		const bottom = renderUI(chart())

		const plot = bySlot(bottom.container, 'chart-plot') as Element

		const legend = bySlot(bottom.container, 'chart-legend') as Element

		expect(plot.compareDocumentPosition(legend) & 4).toBeTruthy()

		const top = renderUI(chart({ legend: 'top' }))

		expect(
			(bySlot(top.container, 'chart-legend') as Element).compareDocumentPosition(
				bySlot(top.container, 'chart-plot') as Element,
			) & 4,
		).toBeTruthy()
	})

	it('renders a lone slice legend entry as a live switch', () => {
		// A single-slice pie with the legend forced on: the one entry is still a
		// switch. Toggling it empties the pie by design, and the forced-on legend
		// holds the switch that brings the slice back.
		const { container } = renderUI(
			chart({ data: [{ source: 'Search', visits: 60 }], legend: true }),
		)

		const item = getSlot<HTMLButtonElement>(container, 'chart-legend-item')

		expect(item.tagName).toBe('BUTTON')

		expect(item).toBePressed()

		expect(allBySlot(container, 'chart-slice')).toHaveLength(1)

		fireEvent.click(item)

		expect(item).toBeUnpressed()

		expect(allBySlot(container, 'chart-slice')).toHaveLength(0)

		fireEvent.click(item)

		expect(allBySlot(container, 'chart-slice')).toHaveLength(1)
	})

	it('sets the legend beside the plot as a share panel with legend="right"', () => {
		const { container } = renderUI(chart({ legend: 'right' }))

		// Panel entries carry each slice's live share after the name.
		const items = allBySlot(container, 'chart-legend-item')

		expect(items.map(legendEntryText)).toEqual(['Search60%', 'Direct25%', 'Referral15%'])

		// Each entry stretches full width so the column shares one edge, but its
		// own content stays left-justified: a full-width button would otherwise
		// center a shorter row's swatch under a longer one's.
		for (const item of items) expect(item.className).toContain('@sm:justify-start')

		const panel = bySlot(container, 'chart-legend') as Element

		// From `@sm`, the entries fill a column, then the next. Below it, they wrap
		// in a centered row under the pie.
		expect(panel.className).toContain('@sm:grid-flow-col')

		expect(panel.className).toContain('@max-sm:flex-wrap')

		// The panel always follows the plot in the DOM, and goes beside it from
		// `@sm`: a left panel reverses the row instead of moving. Below `@sm`, the
		// body is a column, with the panel under the pie.
		const plot = bySlot(container, 'chart-plot') as Element

		expect(plot.compareDocumentPosition(panel) & 4).toBeTruthy()

		const body = bySlot(container, 'chart-body') as Element

		expect(body.className).toMatch(/(^| )flex-col( |$)/)

		expect(body.className).toMatch(/(^| )@sm:flex-row( |$)/)

		const left = renderUI(chart({ legend: 'left' }))

		expect(bySlot(left.container, 'chart-body')?.className).toMatch(
			/(^| )@sm:flex-row-reverse( |$)/,
		)
	})

	it('re-shares the panel details as slices toggle', () => {
		const { container } = renderUI(chart({ legend: 'right' }))

		fireEvent.click(allBySlot(container, 'chart-legend-item')[0] as HTMLButtonElement)

		const texts = allBySlot(container, 'chart-legend-item').map(legendEntryText)

		// Search is off: em-dash; the survivors re-share the whole: 25/40, 15/40.
		expect(texts).toEqual(['Search—', 'Direct63%', 'Referral38%'])
	})

	it('re-shares the sweep when a legend entry toggles a slice off', () => {
		const { container } = renderUI(chart({ labels: { segment: true } }))

		const search = allBySlot(container, 'chart-legend-item')[0] as HTMLButtonElement

		fireEvent.click(search)

		expect(allBySlot(container, 'chart-slice')).toHaveLength(2)

		// Direct and Referral re-share the whole: 25/40 and 15/40.
		expect(allBySlot(container, 'chart-segment-label').map((el) => el.textContent)).toEqual([
			'63%',
			'38%',
		])

		expect(search).toBeUnpressed()

		fireEvent.click(search)

		expect(allBySlot(container, 'chart-slice')).toHaveLength(3)
	})
})

describe('the PieChart header reserve', () => {
	it('counts the title and subtitle against the plot, so a short titled frame reads spark', () => {
		const { container } = renderUI(
			<PieChart
				aria-label="Share"
				title="Share"
				subtitle="By region"
				data={[
					{ k: 'a', v: 1 },
					{ k: 'b', v: 2 },
					{ k: 'c', v: 3 },
				]}
				series={[{ xKey: 'k', yKey: 'v', yName: 'V' }]}
				width={280}
				aspectRatio="16/9"
			/>,
		)

		expect(bySlot(container, 'chart')).toHaveAttribute('data-tier', 'spark')
	})
})

describe('PieChart legend toggle after a filter', () => {
	const categories = DATA.map((row) => row.source)

	it('keeps a slice off when a filter removes an earlier row', () => {
		const { container, rerender } = renderUI(chart({ data: DATA, categories }))

		// Referral goes off.
		fireEvent.click(allBySlot(container, 'chart-legend-item')[2] as HTMLButtonElement)

		expect(allBySlot(container, 'chart-slice')).toHaveLength(2)

		// A filter removes Search, so Referral moves to row 1.
		rerender(chart({ data: DATA.slice(1), categories }))

		expect(allBySlot(container, 'chart-slice')).toHaveLength(1)

		fireEvent.pointerEnter(allBySlot(container, 'chart-slice')[0] as Element)

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Direct')
	})
})

describe('under a LocaleProvider', () => {
	it('writes the segment percents in the ambient locale', () => {
		const { container } = renderUI(
			<LocaleProvider locale="de-DE">{chart({ labels: { segment: true } })}</LocaleProvider>,
		)

		expect(allBySlot(container, 'chart-segment-label').map((el) => el.textContent)).toEqual([
			'60\u00a0%',
			'25\u00a0%',
			'15\u00a0%',
		])
	})
})
