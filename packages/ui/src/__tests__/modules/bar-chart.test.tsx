import { describe, expect, vi } from 'vitest'
import { BarChart } from '../../modules/chart/bar-chart'
import { BAR_LABEL_HEIGHT, TICK_CHAR_WIDTH } from '../../modules/chart/engine/chart-constants'
import { TOUCH_TAP_THRESHOLD, TOUCH_TAP_WINDOW } from '../../primitives/touch/use-touch-tap'
import { act, allBySlot, bySlot, fireEvent, getSlot, nonEmpty, present, renderUI } from '../helpers'
import { axisValues } from '../helpers/axis-labels'
import { it } from '../helpers/fake-clock'
import { subpathCount } from '../helpers/geometry/svg-path'
import { TAP } from '../helpers/press'
import { CHART_RECEDE } from '../helpers/recede'
import { sizeHitLayer } from '../helpers/size-hit-layer'

/**
 * How many bars drew. Each visible series is one `chart-bar` path and each bar
 * an `M`-opened subfigure within it, so the count sums the move-tos across the
 * series paths: the per-bar total the marks used to render as separate paths.
 */
function barCount(container: HTMLElement): number {
	return allBySlot(container, 'chart-bar').reduce(
		(sum, path) => sum + subpathCount(path.getAttribute('d')),
		0,
	)
}

/** The isolation overlay bars: one per pointed/snapped datum, re-drawn full over the dimmed series. */
function spots(container: HTMLElement): Element[] {
	return allBySlot(container, 'chart-bar-spot')
}

const DATA = [
	{ quarter: 'Q1', revenue: 40, costs: 24 },
	{ quarter: 'Q2', revenue: 80, costs: 31 },
	{ quarter: 'Q3', revenue: 65, costs: 28 },
]

const SERIES = [
	{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
	{ xKey: 'quarter', yKey: 'costs', yName: 'Costs' },
] as const

function chart(extra?: Partial<Parameters<typeof BarChart<(typeof DATA)[number]>>[0]>) {
	return (
		<BarChart
			aria-label="Revenue by quarter"
			data={DATA}
			series={[...SERIES]}
			width={400}
			{...extra}
		/>
	)
}

/** A primary touch at (280, 100), which lands inside the Q3 revenue bar. */
const TOUCH = { clientX: 280, clientY: 100, pointerType: 'touch', isPrimary: true }

/** Sends the pointer events of a short tap with no move: over, down, up, and out. */
function tap(hit: Element) {
	fireEvent.pointerOver(hit, TOUCH)

	fireEvent.pointerDown(hit, TOUCH)

	fireEvent.pointerUp(hit, TOUCH)

	fireEvent.pointerOut(hit, TOUCH)
}

describe('BarChart', () => {
	it('draws one grouped bar per series per category', () => {
		const { container } = renderUI(chart())

		expect(barCount(container)).toBe(6)

		expect(bySlot(container, 'chart-plot')).toHaveAttribute('aria-label', 'Revenue by quarter')
	})

	it('draws a track for each bar slot under the marks with track', () => {
		const { container } = renderUI(chart({ track: true }))

		const track = bySlot(container, 'chart-bar-track')

		// Two series in three categories: one track for each slot.
		expect(subpathCount(track?.querySelector(':scope > path')?.getAttribute('d'))).toBe(6)

		// The track sits before the marks, so the bars paint over it.
		const marks = bySlot(container, 'chart-marks')

		expect(
			track && marks && track.compareDocumentPosition(marks) & Node.DOCUMENT_POSITION_FOLLOWING,
		).toBeTruthy()
	})

	it('ends the track of a horizontal chart where a bar at the pinned max ends', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Items completed"
				data={[{ member: 'Priya', completed: 100 }]}
				series={[{ xKey: 'member', yKey: 'completed' }]}
				axes={{ y: { max: 100 } }}
				orientation="horizontal"
				track
				width={400}
			/>,
		)

		const xs = (d: string | null | undefined) =>
			[...(d ?? '').matchAll(/[MLH] (-?[\d.]+)/g)].map((match) => Number(match[1]))

		const track = xs(
			bySlot(container, 'chart-bar-track')?.querySelector(':scope > path')?.getAttribute('d'),
		)

		const bar = xs(bySlot(container, 'chart-bar')?.getAttribute('d'))

		// The axis insets its end from the plot for its last tick label, so the
		// track ends with the axis, not at the plot edge.
		expect(Math.max(...track)).toBe(Math.max(...bar))
	})

	it('draws one track for each stacked column', () => {
		const { container } = renderUI(chart({ track: true, stacked: true }))

		const track = bySlot(container, 'chart-bar-track')

		expect(subpathCount(track?.querySelector(':scope > path')?.getAttribute('d'))).toBe(3)
	})

	// The forced half, that the track does not show under forced colors, is
	// `browser/forced/chart-bar-track.test.tsx`.
	it('draws no track without track, or at the spark tier', () => {
		expect(bySlot(renderUI(chart()).container, 'chart-bar-track')).toBeNull()

		expect(
			bySlot(renderUI(chart({ track: true, width: 120 })).container, 'chart-bar-track'),
		).toBeNull()
	})

	describe('cells', () => {
		/** The revenue series alone, on a 0 to 100 axis with a cell of 20. */
		const cells = (extra?: Parameters<typeof chart>[0]) =>
			chart({
				series: [SERIES[0]],
				axes: { y: { max: 100 } },
				cells: { step: 20 },
				...extra,
			})

		it('draws each bar as its value in whole cells', () => {
			// 40, 80, and 65 light 2, 4, and 3 cells (3.25 rounds down).
			expect(barCount(renderUI(cells()).container)).toBe(9)
		})

		it('draws each cell of the domain under the bars as the track', () => {
			const { container } = renderUI(cells({ track: true }))

			const track = bySlot(container, 'chart-bar-track')

			// Five cells to a column, in three columns.
			expect(subpathCount(track?.querySelector(':scope > path')?.getAttribute('d'))).toBe(15)

			// A flat fill: the hatch tile is for plain bars.
			expect(track?.querySelector('pattern')).toBeNull()
		})

		it('draws plain bars on a log axis', () => {
			const { container } = renderUI(cells({ axes: { y: { scale: 'log' } } }))

			expect(barCount(container)).toBe(3)
		})

		it('draws cells on a stacked chart, which keeps a log axis linear', () => {
			const { container } = renderUI(
				cells({ stacked: true, axes: { y: { max: 100, scale: 'log' } } }),
			)

			expect(barCount(container)).toBe(9)
		})
	})

	it('draws the value of each bar inside it with labels.values, in the label ink of its series', () => {
		const { container } = renderUI(chart({ labels: { values: true }, thick: true }))

		const labels = allBySlot(container, 'chart-bar-label')

		expect(labels.map((label) => label.textContent)).toEqual(['40', '80', '65', '24', '31', '28'])

		// The labels draw with the marks, so they recede and replay with them.
		expect(labels[0]?.closest('[data-slot=chart-marks]')).not.toBeNull()

		expect(bySlot(renderUI(chart()).container, 'chart-bar-label')).toBeNull()
	})

	it('moves every value label past the end of its bar where the bars are too narrow', () => {
		// The default bars are 24 wide: too narrow for a value of two characters and its insets.
		const { container } = renderUI(chart({ labels: { values: true } }))

		const labels = allBySlot(container, 'chart-bar-label')

		// All or none: every bar shows its value.
		expect(labels.map((label) => label.textContent)).toEqual(['40', '80', '65', '24', '31', '28'])

		// Outside, a label takes the series ink on the surface, not the label ink on the fill.
		expect(labels[0]?.getAttribute('class')).toContain('stroke-3')

		const tops = allBySlot(container, 'chart-bar').map((path) =>
			Math.min(
				...[...(path.getAttribute('d') ?? '').matchAll(/V (\S+)/g)].map((m) => Number(m[1])),
			),
		)

		// Each label sits over the top of the highest bar of its series.
		expect(Number(labels[1]?.getAttribute('y'))).toBeLessThan(tops[0] ?? 0)

		expect(Number(labels[4]?.getAttribute('y'))).toBeLessThan(tops[1] ?? 0)
	})

	it('draws no value label where a stacked segment does not fit inside', () => {
		const { container } = renderUI(chart({ labels: { values: true }, stacked: true, width: 160 }))

		expect(bySlot(container, 'chart-bar-label')).toBeNull()
	})

	it('centers each value label in its bar, and moves it along the bar with position', () => {
		const ys = (position?: 'start' | 'end') =>
			allBySlot(
				renderUI(chart({ labels: { values: position ? { position } : true }, thick: true }))
					.container,
				'chart-bar-label',
			).map((label) => Number(label.getAttribute('y')))

		const [center = 0] = ys()

		const [start = 0] = ys('start')

		const [end = 0] = ys('end')

		// A rising bar: its baseline end is lower on the screen than its middle.
		expect(start).toBeGreaterThan(center)

		expect(end).toBeLessThan(center)

		expect(
			getSlot(
				renderUI(chart({ labels: { values: true }, thick: true })).container,
				'chart-bar-label',
			),
		).toHaveAttribute('text-anchor', 'middle')
	})

	it('drops the value labels of a series hidden from the legend at once, while its bars shrink', () => {
		const { container } = renderUI(chart({ animate: true, labels: { values: true }, thick: true }))

		fireEvent.click(allBySlot(container, 'chart-legend-item')[1] as HTMLElement)

		// The costs bars still play their exit, but their labels are gone.
		expect(allBySlot(container, 'chart-bar-label').map((label) => label.textContent)).toEqual([
			'40',
			'80',
			'65',
		])
	})

	it('recedes the value label of each bar off the emphasis, as the bar recedes', () => {
		const { container } = renderUI(
			chart({ labels: { values: true }, thick: true, selectedCategories: ['Q2'] }),
		)

		// Series-major: revenue Q1 to Q3, then costs Q1 to Q3. Only Q2 stays lit.
		expect(
			allBySlot(container, 'chart-bar-label').map((label) =>
				label.getAttribute('class')?.includes(CHART_RECEDE),
			),
		).toEqual([true, false, true, true, false, true])
	})

	it('keeps a standing reference label off the value labels outside the bars', () => {
		// The rule at 70 crosses the outside value of Q3 (65), at the end of the rule.
		const { container } = renderUI(
			chart({
				series: [SERIES[0]],
				labels: { values: true, references: true },
				reference: [{ value: 70, label: 'Target' }],
			}),
		)

		const value = allBySlot(container, 'chart-bar-label').find(
			(label) => label.textContent === '65',
		)

		const rule = getSlot(container, 'chart-reference-label')

		const valueX = Number(value?.getAttribute('x'))

		const valueY = Number(value?.getAttribute('y'))

		const ruleX = Number(rule.getAttribute('x'))

		const ruleWidth = (rule.textContent ?? '').length * TICK_CHAR_WIDTH

		const [x0, x1] =
			rule.getAttribute('text-anchor') === 'end'
				? [ruleX - ruleWidth, ruleX]
				: [ruleX, ruleX + ruleWidth]

		// The two texts share a row, so only the run of the rule can keep them apart.
		expect(Math.abs(Number(rule.getAttribute('y')) - valueY)).toBeLessThan(BAR_LABEL_HEIGHT)

		expect(x1 < valueX - TICK_CHAR_WIDTH || x0 > valueX + TICK_CHAR_WIDTH).toBe(true)
	})

	it('shows the legend for two series and drops it for one', () => {
		const two = renderUI(chart())

		expect(allBySlot(two.container, 'chart-legend-item').map((el) => el.textContent)).toEqual([
			'Revenue',
			'Costs',
		])

		const one = renderUI(
			chart({ series: [{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }] }),
		)

		expect(bySlot(one.container, 'chart-legend')).toBeNull()
	})

	it('opens no tooltip and points no bar on a touch hold', async ({ clock }) => {
		const { container } = renderUI(chart())

		const hit = getSlot(container, 'chart-hit')

		// A touch reads nothing from the chart. The data stays in the menu.
		fireEvent.pointerOver(hit, TOUCH)

		fireEvent.pointerDown(hit, TOUCH)

		fireEvent.pointerMove(hit, { ...TOUCH, clientX: 282 })

		await clock.advance(TOUCH_TAP_WINDOW * 2)

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		expect(spots(container)).toHaveLength(0)

		fireEvent.pointerUp(hit, TOUCH)

		fireEvent.pointerOut(hit, TOUCH)

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('still opens the tooltip and points the bar on a mouse hover', () => {
		const { container } = renderUI(chart())

		const hit = getSlot(container, 'chart-hit')

		const at = { clientX: 280, clientY: 100, pointerType: 'mouse' }

		fireEvent.pointerOver(hit, at)

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q3')

		expect(spots(container)).toHaveLength(1)

		fireEvent.pointerOut(hit, at)

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('selects once on a tap and opens no tooltip', async ({ clock }) => {
		const select = vi.fn()

		const { container } = renderUI(chart({ onCategoryClick: select }))

		const hit = getSlot(container, 'chart-hit')

		tap(hit)

		fireEvent.click(hit, { ...TOUCH, detail: 1 })

		await clock.advance(TOUCH_TAP_WINDOW)

		expect(select).toHaveBeenCalledExactlyOnceWith('Q3', 2, TAP)

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		expect(spots(container)).toHaveLength(0)
	})

	it('cancels the click of a tap, so the browser cannot move it to the legend', () => {
		const select = vi.fn()

		const { container } = renderUI(chart({ onCategoryClick: select }))

		const hit = getSlot(container, 'chart-hit')

		fireEvent.pointerDown(hit, TOUCH)

		fireEvent.pointerUp(hit, TOUCH)

		// A cancelled touch end makes no click.
		expect(fireEvent.touchEnd(hit)).toBe(false)

		expect(select).toHaveBeenCalledOnce()
	})

	it('selects on a tap whose click the browser holds back', () => {
		const select = vi.fn()

		const { container } = renderUI(chart({ onCategoryClick: select }))

		const hit = getSlot(container, 'chart-hit')

		// iOS Safari holds back the click of a tap that changes the page.
		tap(hit)

		expect(select).toHaveBeenCalledOnce()
	})

	it('selects nothing on a touch hold or a touch drag', async ({ clock }) => {
		const select = vi.fn()

		const { container } = renderUI(chart({ onCategoryClick: select }))

		const hit = getSlot(container, 'chart-hit')

		fireEvent.pointerOver(hit, TOUCH)

		fireEvent.pointerDown(hit, TOUCH)

		await clock.advance(TOUCH_TAP_WINDOW)

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		fireEvent.pointerUp(hit, TOUCH)

		fireEvent.pointerOut(hit, TOUCH)

		// A press shorter than a long press still gives a click.
		fireEvent.click(hit, { ...TOUCH, detail: 1 })

		const moved = { ...TOUCH, clientX: 280 - TOUCH_TAP_THRESHOLD - 1 }

		fireEvent.pointerOver(hit, TOUCH)

		fireEvent.pointerDown(hit, TOUCH)

		fireEvent.pointerMove(hit, moved)

		fireEvent.pointerUp(hit, moved)

		fireEvent.pointerOut(hit, moved)

		expect(select).not.toHaveBeenCalled()
	})

	it('under the click trigger, activates once on a tap and pins no tooltip', async ({ clock }) => {
		const select = vi.fn()

		const { container } = renderUI(
			chart({ tooltip: { trigger: 'click' }, onCategoryClick: select }),
		)

		const hit = getSlot(container, 'chart-hit')

		fireEvent.pointerOver(hit, TOUCH)

		fireEvent.pointerDown(hit, TOUCH)

		fireEvent.pointerMove(hit, TOUCH)

		fireEvent.pointerUp(hit, TOUCH)

		// A cancelled touch end makes no click.
		expect(fireEvent.touchEnd(hit)).toBe(false)

		// A click that the browser still sends does not pin the readout.
		fireEvent.click(hit, { ...TOUCH, detail: 1 })

		fireEvent.pointerOut(hit, TOUCH)

		await clock.advance(TOUCH_TAP_WINDOW)

		expect(select).toHaveBeenCalledExactlyOnceWith('Q3', 2, TAP)

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		expect(spots(container)).toHaveLength(0)

		// A mouse click still pins the readout and activates.
		fireEvent.pointerDown(hit, { clientX: 280, clientY: 100, pointerType: 'mouse' })

		fireEvent.click(hit, { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q3')

		expect(select).toHaveBeenCalledTimes(2)
	})

	it('under the click trigger, points no bar on a touch hold', async ({ clock }) => {
		const { container } = renderUI(chart({ tooltip: { trigger: 'click' } }))

		const hit = getSlot(container, 'chart-hit')

		fireEvent.pointerDown(hit, TOUCH)

		fireEvent.pointerMove(hit, { ...TOUCH, clientX: 282 })

		await clock.advance(TOUCH_TAP_WINDOW * 2)

		fireEvent.pointerUp(hit, TOUCH)

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		expect(spots(container)).toHaveLength(0)
	})

	it('under the click trigger, shows the next pinned band after Escape closes a pin', () => {
		const { container } = renderUI(chart({ tooltip: { trigger: 'click' } }))

		const hit = getSlot(container, 'chart-hit')

		const pin = (clientX: number) => {
			fireEvent.pointerDown(hit, { clientX, clientY: 100, pointerType: 'mouse' })

			fireEvent.click(hit, { clientX, clientY: 100 })
		}

		pin(280)

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q3')

		fireEvent.keyDown(document.body, { key: 'Escape' })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		pin(60)

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q1')
	})

	it('selects on a mouse click', () => {
		const select = vi.fn()

		const { container } = renderUI(chart({ onCategoryClick: select }))

		const hit = getSlot(container, 'chart-hit')

		const at = { clientX: 280, clientY: 100, pointerType: 'mouse' }

		fireEvent.pointerDown(hit, at)

		fireEvent.pointerUp(hit, at)

		fireEvent.click(hit, at)

		expect(select).toHaveBeenCalledOnce()
	})

	it('selects no text in the chart, labels included', () => {
		const { container } = renderUI(chart())

		expect(bySlot(container, 'chart')?.className).toContain('select-none')
	})

	it('lists every series in the tooltip while the pointer is on a bar', () => {
		const { container } = renderUI(chart())

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		const hit = getSlot(container, 'chart-hit')

		// jsdom boxes sit at 0, so client coordinates map straight into the plot;
		// (280, 100) lands inside Q3's revenue bar.
		fireEvent.pointerMove(hit, { clientX: 280, clientY: 100 })

		const tooltip = bySlot(container, 'tooltip-content')

		expect(tooltip?.textContent).toContain('Q3')

		expect(tooltip?.textContent).toContain('65')

		expect(tooltip?.textContent).toContain('28')

		// Above the bar tops, or in the gap between groups, the tooltip stays away.
		fireEvent.pointerMove(hit, { clientX: 280, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		fireEvent.pointerMove(hit, { clientX: 260, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		fireEvent.pointerMove(hit, { clientX: 280, clientY: 100 })

		fireEvent.pointerLeave(hit)

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('pins the readout to a click under trigger click, ignoring hover', () => {
		const { container } = renderUI(chart({ tooltip: { trigger: 'click' } }))

		const hit = getSlot(container, 'chart-hit')

		// Movement never summons the readout under the click trigger; it only points
		// the cursor at the bars: `data-hit` over Q3's bar, none over the gap
		// above it (this chart doesn't snap).
		fireEvent.pointerMove(hit, { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		expect(hit).toHaveAttribute('data-hit')

		// The kata gives the attribute the pointer cursor.
		expect(hit.getAttribute('class')).toContain('data-hit:cursor-pointer')

		fireEvent.pointerMove(hit, { clientX: 280, clientY: 20 })

		expect(hit).not.toHaveAttribute('data-hit')

		// A pointer that leaves on a mark takes the attribute with it.
		fireEvent.pointerMove(hit, { clientX: 280, clientY: 100 })

		fireEvent.pointerLeave(hit)

		expect(hit).not.toHaveAttribute('data-hit')

		// A click on Q3's bar pins its readout.
		fireEvent.click(hit, { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q3')

		// Clicking the same band again dismisses it.
		fireEvent.click(hit, { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('carries the click cursor across the whole plot when the readout snaps', () => {
		const { container } = renderUI(
			chart({ tooltip: { trigger: 'click' }, crosshair: { snap: true } }),
		)

		// A snapping chart reads a click anywhere, so the whole hit layer is a pointer
		// rather than only the bars.
		expect(bySlot(container, 'chart-hit')?.getAttribute('class')).toContain('cursor-pointer')
	})

	it('reports a band click through onCategoryClick with its label and index', () => {
		const clicks: [string, number][] = []

		const { container } = renderUI(
			chart({ onCategoryClick: (category, index) => clicks.push([category, index]) }),
		)

		const hit = getSlot(container, 'chart-hit')

		// The bands read as clickable, and a click on Q3's band reports it.
		expect(hit.getAttribute('class')).toContain('cursor-pointer')

		fireEvent.click(hit, { clientX: 280, clientY: 100 })

		expect(clicks).toEqual([['Q3', 2]])

		// Hover tooltips still track: activation never hijacks the readout.
		fireEvent.pointerMove(hit, { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q3')
	})

	it('reports a band click through onCategoryClick under the click trigger too', () => {
		const clicks: string[] = []

		const { container } = renderUI(
			chart({
				tooltip: { trigger: 'click' },
				onCategoryClick: (category) => clicks.push(category),
			}),
		)

		const hit = getSlot(container, 'chart-hit')

		// One gesture pins the readout AND reports the activation.
		fireEvent.click(hit, { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q3')

		expect(clicks).toEqual(['Q3'])
	})

	it('mounts the hit layer for onCategoryClick even with the tooltip off', () => {
		const clicks: string[] = []

		const { container } = renderUI(
			chart({ tooltip: false, onCategoryClick: (category) => clicks.push(category) }),
		)

		const hit = getSlot(container, 'chart-hit')

		fireEvent.click(hit, { clientX: 60, clientY: 100 })

		expect(clicks).toEqual(['Q1'])
	})

	it('keeps the band-click cursor over the bare band under the click trigger', () => {
		const { container } = renderUI(
			chart({ tooltip: { trigger: 'click' }, onCategoryClick: () => {} }),
		)

		const hit = getSlot(container, 'chart-hit')

		// Above the bars a click still reports the band, so the cursor stays a pointer.
		fireEvent.pointerMove(hit, { clientX: 280, clientY: 20 })

		expect(hit.getAttribute('class')).toContain('cursor-pointer')
	})

	it('clears the readout and the crosshair when the hit layer unmounts under the pointer', () => {
		const { container, rerender } = renderUI(chart({ crosshair: { x: true, y: true } }))

		fireEvent.pointerMove(getSlot(container, 'chart-hit'), { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'chart-crosshair')).not.toBeNull()

		// The data goes empty, so the hit layer unmounts with no pointer event.
		rerender(chart({ crosshair: { x: true, y: true }, data: [] }))

		expect(bySlot(container, 'chart-crosshair')).toBeNull()

		rerender(chart({ crosshair: { x: true, y: true } }))

		expect(bySlot(container, 'chart-crosshair')).toBeNull()
	})

	it('draws no crosshair at a pinned band that the data no longer holds', () => {
		const { container, rerender } = renderUI(
			chart({ tooltip: { trigger: 'click' }, crosshair: { x: true, y: true } }),
		)

		fireEvent.click(getSlot(container, 'chart-hit'), { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'chart-crosshair')).not.toBeNull()

		rerender(
			chart({
				tooltip: { trigger: 'click' },
				crosshair: { x: true, y: true },
				data: DATA.slice(0, 2),
			}),
		)

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		expect(bySlot(container, 'chart-crosshair')).toBeNull()
	})

	it('maps the pointer through a scaled box, as under an ancestor zoom', () => {
		const { container } = renderUI(chart())

		const hit = getSlot(container, 'chart-hit')

		// The box of the hit rect on screen is twice the size of the plot.
		const { width: plotWidth, height: plotHeight } = sizeHitLayer(hit, 2)

		// A quarter across the box is a quarter across the plot: the first band.
		fireEvent.pointerMove(hit, { clientX: plotWidth / 2, clientY: plotHeight * 1.8 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q1')
	})

	it('dismisses on an off-mark click without stranding the band (no snap)', () => {
		const { container } = renderUI(chart({ tooltip: { trigger: 'click' } }))

		const hit = getSlot(container, 'chart-hit')

		fireEvent.click(hit, { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q3')

		// A click above the bars reads nothing on a non-snap chart, so it dismisses
		// rather than pinning a hidden band.
		fireEvent.click(hit, { clientX: 280, clientY: 20 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// The next click on the bar still opens it: no dead click from a stray index.
		fireEvent.click(hit, { clientX: 280, clientY: 100 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Q3')
	})

	it('clears the pointed bar when its category leaves the data', () => {
		const { container, rerender } = renderUI(chart())

		const rest = allBySlot(container, 'chart-bar').map((bar) => bar.getAttribute('class'))

		// The pointer rests on the revenue bar of Q3.
		fireEvent.pointerMove(getSlot(container, 'chart-hit'), { clientX: 280, clientY: 100 })

		expect(spots(container)).toHaveLength(1)

		rerender(chart({ data: DATA.slice(0, 2) }))

		// Q3 is gone, so no bar is pointed. No series recedes.
		const after = allBySlot(container, 'chart-bar').map((bar) => bar.getAttribute('class'))

		expect(after).toEqual(rest)
	})

	it('isolates the snapped nearest bar past the bars when the crosshair snaps', () => {
		const snapped = renderUI(chart({ crosshair: { x: true, y: false, snap: true } }))

		const hit = getSlot(snapped.container, 'chart-hit')

		// High above the bars, late in the band axis: off every bar's own span.
		const probe = { clientX: Number(hit.getAttribute('width')) * 0.8, clientY: 5 }

		fireEvent.pointerMove(hit, probe)

		const dimmed = (container: HTMLElement) =>
			allBySlot(container, 'chart-bar').every((bar) =>
				bar.getAttribute('class')?.includes(CHART_RECEDE),
			)

		// Isolation mirrors the snapped readout: every series path recedes and the
		// nearest bar lifts alone as the overlay.
		expect(dimmed(snapped.container)).toBe(true)

		expect(spots(snapped.container)).toHaveLength(1)

		// Without the snap the readout reads nothing here, so nothing isolates.
		const free = renderUI(chart())

		fireEvent.pointerMove(getSlot(free.container, 'chart-hit'), probe)

		expect(dimmed(free.container)).toBe(false)

		expect(spots(free.container)).toHaveLength(0)
	})

	it('rules a horizontal value line at the pointer with crosshair x', () => {
		const { container } = renderUI(chart({ crosshair: { x: true, y: false } }))

		expect(bySlot(container, 'chart-crosshair-x')).toBeNull()

		const hit = getSlot(container, 'chart-hit')

		fireEvent.pointerMove(hit, { clientX: 390, clientY: 70 })

		const line = bySlot(container, 'chart-crosshair-x')

		expect(line).not.toBeNull()

		// A horizontal rule spanning the plot width at the pointer's height.
		const y = line?.getAttribute('y1')

		expect(line?.getAttribute('y2')).toBe(y)

		expect(Number(line?.getAttribute('x2'))).toBeGreaterThan(Number(line?.getAttribute('x1')))

		// It follows the pointer down the value axis.
		fireEvent.pointerMove(hit, { clientX: 390, clientY: 120 })

		expect(bySlot(container, 'chart-crosshair-x')?.getAttribute('y1')).not.toBe(y)

		fireEvent.pointerLeave(hit)

		expect(bySlot(container, 'chart-crosshair-x')).toBeNull()
	})

	it('draws the crosshair only when asked; snap locks the vertical rule to the band', () => {
		const off = renderUI(chart())

		fireEvent.pointerMove(getSlot(off.container, 'chart-hit'), {
			clientX: 200,
			clientY: 70,
		})

		// Opt-in: neither rule without a crosshair prop.
		expect(bySlot(off.container, 'chart-crosshair-x')).toBeNull()

		expect(bySlot(off.container, 'chart-crosshair-y')).toBeNull()

		// A free vertical rule follows the pointer's x.
		const free = renderUI(chart({ crosshair: { x: false, y: true } }))

		const freeHit = getSlot(free.container, 'chart-hit')

		fireEvent.pointerMove(freeHit, { clientX: 300, clientY: 70 })

		const freeX = bySlot(free.container, 'chart-crosshair-y')?.getAttribute('x1')

		fireEvent.pointerMove(freeHit, { clientX: 312, clientY: 70 })

		expect(bySlot(free.container, 'chart-crosshair-y')?.getAttribute('x1')).not.toBe(freeX)

		// A snapped rule holds its band center across small moves.
		const snapped = renderUI(chart({ crosshair: { x: false, y: true, snap: true } }))

		const snappedHit = getSlot(snapped.container, 'chart-hit')

		fireEvent.pointerMove(snappedHit, { clientX: 300, clientY: 70 })

		const snapX = bySlot(snapped.container, 'chart-crosshair-y')?.getAttribute('x1')

		fireEvent.pointerMove(snappedHit, { clientX: 308, clientY: 70 })

		expect(bySlot(snapped.container, 'chart-crosshair-y')?.getAttribute('x1')).toBe(snapX)
	})

	it('snaps the horizontal value line onto a bar top with crosshair snap', () => {
		const free = renderUI(chart({ crosshair: { x: true, y: false } }))

		fireEvent.pointerMove(getSlot(free.container, 'chart-hit'), {
			clientX: 200,
			clientY: 55,
		})

		const freeY = bySlot(free.container, 'chart-crosshair-x')?.getAttribute('y1')

		const snapped = renderUI(chart({ crosshair: { x: true, y: false, snap: true } }))

		fireEvent.pointerMove(getSlot(snapped.container, 'chart-hit'), {
			clientX: 200,
			clientY: 55,
		})

		// Snap pulls the rule off the pointer onto the nearest series value.
		expect(bySlot(snapped.container, 'chart-crosshair-x')?.getAttribute('y1')).not.toBe(freeY)
	})

	it('reads a bare crosshair as both rails and treats x / y as subtractive overrides', () => {
		// The boolean shorthand draws both rails.
		const both = renderUI(chart({ crosshair: true }))

		fireEvent.pointerMove(getSlot(both.container, 'chart-hit'), {
			clientX: 200,
			clientY: 70,
		})

		expect(bySlot(both.container, 'chart-crosshair-x')).not.toBeNull()

		expect(bySlot(both.container, 'chart-crosshair-y')).not.toBeNull()

		// An object without x / y means both too: snap rides along.
		const snapped = renderUI(chart({ crosshair: { snap: true } }))

		fireEvent.pointerMove(getSlot(snapped.container, 'chart-hit'), {
			clientX: 200,
			clientY: 70,
		})

		expect(bySlot(snapped.container, 'chart-crosshair-x')).not.toBeNull()

		expect(bySlot(snapped.container, 'chart-crosshair-y')).not.toBeNull()

		// y: false subtracts the vertical rule, leaving only the horizontal.
		const xOnly = renderUI(chart({ crosshair: { y: false } }))

		fireEvent.pointerMove(getSlot(xOnly.container, 'chart-hit'), {
			clientX: 200,
			clientY: 70,
		})

		expect(bySlot(xOnly.container, 'chart-crosshair-x')).not.toBeNull()

		expect(bySlot(xOnly.container, 'chart-crosshair-y')).toBeNull()

		// x: false subtracts the horizontal rule, leaving only the vertical.
		const yOnly = renderUI(chart({ crosshair: { x: false } }))

		fireEvent.pointerMove(getSlot(yOnly.container, 'chart-hit'), {
			clientX: 200,
			clientY: 70,
		})

		expect(bySlot(yOnly.container, 'chart-crosshair-y')).not.toBeNull()

		expect(bySlot(yOnly.container, 'chart-crosshair-x')).toBeNull()
	})

	it('omits bars for non-finite values and dashes them in the readout', () => {
		const gappy = [
			{ quarter: 'Q1', revenue: 40, costs: 1 },
			{ quarter: 'Q2', revenue: Number.NaN, costs: 2 },
			{ quarter: 'Q3', revenue: 65, costs: 3 },
		]

		const { container } = renderUI(
			chart({ data: gappy, series: [{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }] }),
		)

		expect(barCount(container)).toBe(2)

		expect(bySlot(container, 'chart-table')?.textContent).toContain('—')
	})

	it('keeps each animated bar on its own node when the legend hides a series', () => {
		// A bar keys on its series, not on its draw slot. Hidden and shown again, a
		// middle series takes a new node, and the series after it keeps its own, so
		// it does not replay the grow.
		const { container } = renderUI(
			chart({
				animate: true,
				series: [
					{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue', color: '#ff0000' },
					{ xKey: 'quarter', yKey: 'costs', yName: 'Costs', color: '#00ff00' },
					{ xKey: 'quarter', yKey: 'revenue', yName: 'Target', color: '#0000ff' },
				],
			}),
		)

		const blue = () => container.querySelector('[data-slot="chart-bar"][fill="#0000ff"]')

		const before = blue()

		expect(before).not.toBeNull()

		const costs = allBySlot(container, 'chart-legend-item')[1] as Element

		fireEvent.click(costs)

		expect(blue()).toBe(before)

		fireEvent.click(costs)

		expect(blue()).toBe(before)
	})

	it('strokes the category axis line with the axis ink', () => {
		const { container } = renderUI(chart())

		const line = getSlot(container, 'chart-axis-x').querySelector('line')

		// The recipe object would write its key names (`line title`) as classes and
		// leave the line with no stroke.
		expect(line?.getAttribute('class')).toContain('stroke-zinc-300')
	})

	it('still renders the marks under animate', () => {
		const { container } = renderUI(chart({ animate: true }))

		expect(barCount(container)).toBe(6)
	})

	it('renders the legend as toggle buttons, centered on mobile', () => {
		const { container } = renderUI(chart())

		const className = bySlot(container, 'chart-legend')?.className

		expect(className).toContain('justify-center')

		const [item] = allBySlot(container, 'chart-legend-item')

		expect(item?.tagName).toBe('BUTTON')

		expect(item).toBePressed()

		expect(item?.className).toContain('cursor-pointer')
	})

	it('renders a lone forced-on legend entry as a live switch', () => {
		// One series defaults the legend off; force it on. The lone entry is still a
		// switch (a button, the toolbar's sole Tab stop) and toggling it off empties
		// the plot, with the forced-on legend holding the switch that brings it back.
		const { container } = renderUI(
			chart({ series: [{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }], legend: true }),
		)

		const item = getSlot<HTMLButtonElement>(container, 'chart-legend-item')

		expect(item.textContent).toBe('Revenue')

		expect(item.tagName).toBe('BUTTON')

		expect(item).toBePressed()

		expect(item.tabIndex).toBe(0)

		expect(bySlot(container, 'chart-legend')).toHaveRole('toolbar')

		expect(barCount(container)).toBe(3)

		fireEvent.click(item)

		expect(item).toBeUnpressed()

		expect(barCount(container)).toBe(0)

		fireEvent.click(item)

		expect(barCount(container)).toBe(3)
	})

	it('roves legend focus with the arrow keys as one tab stop, clearing on Escape', async () => {
		const { container } = renderUI(chart())

		const items = allBySlot(container, 'chart-legend-item') as HTMLButtonElement[]

		// Single tab stop: exactly one item is arrow-reachable at rest.
		expect(items.filter((el) => el.tabIndex === 0)).toHaveLength(1)

		// Raw focus() drives the legend's emphasis state, so flush it under act.
		act(() => items[0]?.focus())

		fireEvent.keyDown(items[0] as Element, { key: 'ArrowRight' })

		expect(document.activeElement).toBe(items[1])

		fireEvent.keyDown(items[1] as Element, { key: 'Escape' })

		expect(document.activeElement).not.toBe(items[1])
	})

	it('carries a keyboard focus ring on legend entries', () => {
		const { container } = renderUI(chart())

		expect(bySlot(container, 'chart-legend-item')?.className).toContain('focus-visible:ring-2')
	})

	it('holds the selected categories lit, and recedes the rest', () => {
		const { container } = renderUI(chart({ selectedCategories: ['Q2'] }))

		for (const series of allBySlot(container, 'chart-bar')) {
			expect(series.getAttribute('class')).toContain(CHART_RECEDE)
		}

		// One lit bar re-draws over each dimmed series: Q2 of revenue and of costs.
		expect(spots(container).map((spot) => subpathCount(spot.getAttribute('d')))).toEqual([1, 1])
	})

	it('keeps a cleared selection lit while the rest fade back up', () => {
		const { container, rerender } = renderUI(chart({ selectedCategories: ['Q2'] }))

		const before = spots(container).map((spot) => spot.getAttribute('d'))

		rerender(chart({ selectedCategories: [] }))

		for (const series of allBySlot(container, 'chart-bar')) {
			expect(series.getAttribute('class')).not.toContain(CHART_RECEDE)
		}

		// The Q2 bars stay drawn over the lift and hide when the fade ends.
		expect(spots(container).map((spot) => spot.getAttribute('d'))).toEqual(before)

		for (const spot of spots(container)) {
			expect(spot.getAttribute('class')).toContain('invisible')
		}
	})

	it('moves a held selection at once, with no trail of the old bar', () => {
		const { container, rerender } = renderUI(chart({ selectedCategories: ['Q2'] }))

		const q2 = spots(container).map((spot) => spot.getAttribute('d'))

		rerender(chart({ selectedCategories: ['Q3'] }))

		const q3 = spots(container)

		expect(q3.map((spot) => spot.getAttribute('d'))).not.toEqual(q2)

		for (const spot of q3) {
			expect(spot.getAttribute('class')).not.toContain('invisible')
		}
	})

	it('selects nothing for an empty list', () => {
		const { container } = renderUI(chart({ selectedCategories: [] }))

		expect(allBySlot(container, 'chart-bar')[0]?.getAttribute('class')).not.toContain(CHART_RECEDE)

		expect(spots(container)).toHaveLength(0)
	})

	it('dims the other series while a legend entry is hovered', () => {
		const { container } = renderUI(chart())

		const costs = allBySlot(container, 'chart-legend-item')[1] as Element

		fireEvent.pointerEnter(costs)

		const bars = allBySlot(container, 'chart-bar')

		// Revenue path (first series) dims; the costs path stays full.
		expect(bars[0]?.getAttribute('class')).toContain(CHART_RECEDE)

		expect(bars[1]?.getAttribute('class')).not.toContain(CHART_RECEDE)

		fireEvent.pointerLeave(costs)

		expect(allBySlot(container, 'chart-bar')[0]?.getAttribute('class')).not.toContain(CHART_RECEDE)
	})

	it('toggles a series off and un-presses its legend entry', () => {
		const { container } = renderUI(chart())

		const costs = allBySlot(container, 'chart-legend-item')[1] as HTMLButtonElement

		fireEvent.click(costs)

		expect(barCount(container)).toBe(3)

		expect(costs).toBeUnpressed()

		// The tooltip readout follows the toggle; the lone series recenters, so
		// (305, 100) sits on Q3's remaining revenue bar.
		fireEvent.pointerMove(getSlot(container, 'chart-hit'), {
			clientX: 305,
			clientY: 100,
		})

		expect(bySlot(container, 'tooltip-content')?.textContent).not.toContain('Costs')

		fireEvent.click(costs)

		expect(barCount(container)).toBe(6)
	})

	it('routes formatValue through ticks, tooltip, and the data table', () => {
		const { container } = renderUI(chart({ formatValue: (value) => `$${value}` }))

		const yAxis = bySlot(container, 'chart-axis-y')

		expect(yAxis?.textContent).toContain('$')

		// The '$'-prefixed ticks widen the value gutter, narrowing the plot and
		// nudging the bars right; (280, 100) sits on Q3's revenue bar under it.
		fireEvent.pointerMove(getSlot(container, 'chart-hit'), {
			clientX: 280,
			clientY: 100,
		})

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('$65')

		expect(bySlot(container, 'chart-table')?.textContent).toContain('$65')
	})

	it('sizes the frame height from the aspect ratio, explicit height winning', () => {
		const ratio = renderUI(chart({ aspectRatio: '16/9' }))

		// 400 wide at 16/9 → 225 tall, carried by the viewBox.
		expect(ratio.container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 400 225')

		const square = renderUI(chart({ aspectRatio: 1 }))

		expect(square.container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 400 400')

		const fixed = renderUI(chart({ height: 260 }))

		expect(fixed.container.querySelector('svg')).toHaveAttribute('viewBox', '0 0 400 260')
	})

	it('carries the whole-chart ratio on the figure when a legend shares the aspect box', () => {
		// Two series show a legend, so the ratio describes the whole chart: the
		// figure wrapper carries the CSS aspect-ratio and the plot fills what the
		// legend leaves, rather than the plot box reserving the ratio alone.
		const { container } = renderUI(chart({ aspectRatio: '16/9' }))

		const figure = getSlot(container, 'chart-figure')

		expect(figure).toHaveStyle({ aspectRatio: `${16 / 9}` })

		// The plot box no longer reserves its own ratio: it fills the region the
		// figure sized.
		expect(bySlot(container, 'aspect-ratio')).toBeNull()
	})

	it('carries the ratio on the figure even with no legend, so a parent can clamp it', () => {
		// One series shows no legend, but the ratio still rides the figure as a CSS
		// preference: a definite-height parent clamps the whole chart (the box-law)
		// rather than the plot box forcing its own height and overflowing it.
		const { container } = renderUI(
			chart({
				series: [{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }],
				aspectRatio: '16/9',
			}),
		)

		const figure = getSlot(container, 'chart-figure')

		expect(figure).toHaveStyle({ aspectRatio: `${16 / 9}` })

		// The plot box reserves no ratio of its own: it fills and measures the figure.
		expect(bySlot(container, 'aspect-ratio')).toBeNull()

		const plot = getSlot(container, 'chart-plot')

		expect(plot.className).toContain('flex-1')

		expect((plot.firstElementChild as HTMLElement).className).toContain('size-full')

		// `max-h-full` lets a shorter parent clamp the figure below the ratio's ask.
		expect(figure.className).toContain('max-h-full')
	})

	it('takes a fixed pixel height with no ratio reserved when a height is set', () => {
		const fixed = renderUI(chart({ height: 260 }))

		expect(bySlot(fixed.container, 'aspect-ratio')).toBeNull()

		expect(bySlot(fixed.container, 'chart-figure')?.style.aspectRatio).toBe('')

		expect(
			(bySlot(fixed.container, 'chart-plot')?.firstElementChild as HTMLElement | undefined)?.style
				.height,
		).toBe('260px')
	})

	// A user who moves from table to table knows which chart a table is for.
	it('names the visually-hidden table by the name of the plot', () => {
		const labelled = renderUI(chart())

		const caption = getSlot(labelled.container, 'chart-table').querySelector('caption')

		expect(caption?.textContent).toBe('Revenue by quarter')

		labelled.unmount()

		const { container } = renderUI(
			<>
				<h2 id="chart-name">Quarterly revenue</h2>
				{chart({ 'aria-label': undefined, 'aria-labelledby': 'chart-name' })}
			</>,
		)

		expect(getSlot(container, 'chart-table')).toHaveAttribute('aria-labelledby', 'chart-name')
	})

	it('renders an empty frame for empty data', () => {
		const { container } = renderUI(chart({ data: [] }))

		expect(barCount(container)).toBe(0)

		expect(bySlot(container, 'chart-table')).toBeNull()

		expect(bySlot(container, 'chart-plot')).not.toBeNull()

		// No value yields a domain, so no axis or grid invents one: the zero
		// baseline alone drew 0 to 1 ticks that an empty line chart never drew.
		expect(bySlot(container, 'chart-axis-y')).toBeNull()

		expect(bySlot(container, 'chart-grid-lines')).toBeNull()
	})

	it('scales stacked bars to the per-category sum, one segment per series', () => {
		const grouped = renderUI(chart())

		// Grouped tops out at the largest single value (80), so no tick reaches 100.
		expect(bySlot(grouped.container, 'chart-axis-y')?.textContent).not.toContain('100')

		const stacked = renderUI(chart({ stacked: true }))

		// One segment per series per category still.
		expect(barCount(stacked.container)).toBe(6)

		// The value axis now spans the summed column (Q2 = 80 + 31 = 111), so a
		// three-figure tick appears that the grouped chart never reaches.
		expect(bySlot(stacked.container, 'chart-axis-y')?.textContent).toContain('100')
	})

	it('reads the stacked tooltip top segment first, the grouped one in series order', () => {
		// A snapping crosshair carries the readout to the nearest column, so the probe
		// lands anywhere over the plot and still lists both series.
		const grouped = renderUI(chart({ crosshair: { x: true, y: true, snap: true } }))

		fireEvent.pointerMove(getSlot(grouped.container, 'chart-hit'), {
			clientX: 280,
			clientY: 40,
		})

		const groupedText = getSlot(grouped.container, 'tooltip-content').textContent ?? ''

		// Grouped bars grow from one baseline, so the readout keeps the declared order.
		expect(groupedText).toContain('Revenue')

		expect(groupedText.indexOf('Revenue')).toBeLessThan(groupedText.indexOf('Costs'))

		const stacked = renderUI(chart({ stacked: true, crosshair: { x: true, y: true, snap: true } }))

		fireEvent.pointerMove(getSlot(stacked.container, 'chart-hit'), {
			clientX: 280,
			clientY: 40,
		})

		const stackedText = getSlot(stacked.container, 'tooltip-content').textContent ?? ''

		// Costs piles on top of Revenue, so the readout reverses to read the column top
		// to bottom: the top segment first.
		expect(stackedText).toContain('Costs')

		expect(stackedText.indexOf('Costs')).toBeLessThan(stackedText.indexOf('Revenue'))

		// The hidden data table keeps the declared series order regardless.
		expect(
			[
				...stacked.container.querySelectorAll('[data-slot="chart-table"] thead th[scope="col"]'),
			].map((th) => th.textContent),
		).toEqual(['Revenue', 'Costs'])
	})

	it('widens the bars to fill the band under thick', () => {
		// The first bar's left edge, off the `M x0 …` that opens its path.
		const leftEdge = (container: HTMLElement) =>
			Number(
				getSlot(container, 'chart-bar')
					.getAttribute('d')
					?.match(/^M\s+([\d.]+)/)?.[1],
			)

		const spec = renderUI(
			chart({ series: [{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }] }),
		)

		const wide = renderUI(
			chart({ series: [{ xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' }], thick: true }),
		)

		// Thick fills the band, so the bar starts further out than the centered
		// spec-width one: proof the flag reaches the geometry.
		expect(leftEdge(wide.container)).toBeLessThan(leftEdge(spec.container))
	})
})

/** The least y that each `M`-opened subfigure of a path reaches: the drawn top of a vertical bar. */
function subfigureTops(d: string): number[] {
	return d
		.split('M')
		.filter((part) => part.trim() !== '')
		.map((part) => {
			// The y of each `M` and `L` point, and the end point of each arc.
			const ys = [
				...` M${part}`.matchAll(/[ML] (-?[\d.]+) (-?[\d.]+)/g),
				...part.matchAll(/A (?:-?[\d.]+ ){5}(-?[\d.]+) (-?[\d.]+)/g),
			].map((match) => Number(match[2]))

			return Math.min(...ys)
		})
}

describe('BarChart stacked with a negative value', () => {
	it('keeps a positive segment inside the value domain', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Stack"
				data={[
					{ c: 'A', p: 5, n: -3 },
					{ c: 'B', p: 1, n: 1 },
				]}
				series={[
					{ xKey: 'c', yKey: 'p', yName: 'P' },
					{ xKey: 'c', yKey: 'n', yName: 'N' },
				]}
				width={400}
				height={300}
				stacked
			/>,
		)

		const [pPath, nPath] = allBySlot(container, 'chart-bar')

		// Series P draws column A (5) as its first subfigure.
		const [aTop] = subfigureTops(pPath?.getAttribute('d') ?? '')

		// Series N draws the upper segment of column B (1 to 2). The -3 of column A takes no segment.
		const [bTop] = subfigureTops(nPath?.getAttribute('d') ?? '')

		// Column A reaches 5 and column B reaches 2, so column A is taller (a smaller y).
		expect(aTop).toBeLessThan(bTop as number)

		expect(Math.max(...axisValues(container, 'chart-axis-y'))).toBeGreaterThanOrEqual(5)
	})
})

describe('BarChart category labels', () => {
	/** The x-axis labels of a one-series chart over `data`. */
	function bandLabels(data: { x: string | number; v: number }[]) {
		const { container } = renderUI(
			<BarChart
				aria-label="Revenue"
				width={600}
				data={data}
				series={[{ xKey: 'x', yKey: 'v', yName: 'Revenue' }]}
			/>,
		)

		return [...getSlot(container, 'chart-axis-x').querySelectorAll('text')].map(
			(node) => node.textContent,
		)
	}

	it('labels numeric year categories as the years', () => {
		const labels = bandLabels([
			{ x: 2022, v: 1 },
			{ x: 2023, v: 2 },
			{ x: 2024, v: 3 },
		])

		expect(labels).toEqual(['2022', '2023', '2024'])
	})

	it('labels "Region <n>" categories as written, not as dates', () => {
		const labels = bandLabels([
			{ x: 'Region 1', v: 1 },
			{ x: 'Region 2', v: 2 },
			{ x: 'Region 3', v: 3 },
		])

		expect(labels).toEqual(['Region 1', 'Region 2', 'Region 3'])
	})
})

describe('BarChart tickLayout', () => {
	const LONG_CATEGORIES = [
		'January Sales',
		'February Sales',
		'March Sales',
		'April Sales',
		'May Sales',
		'June Sales',
	]

	function longChart(
		extra?: Partial<Parameters<typeof BarChart<{ month: string; total: number }>>[0]>,
	) {
		return renderUI(
			<BarChart
				aria-label="Monthly totals"
				data={LONG_CATEGORIES.map((month, index) => ({ month, total: (index + 1) * 10 }))}
				series={[{ xKey: 'month', yKey: 'total', yName: 'Total' }]}
				// Standard width, where the band thins its labels (and rotate can
				// tilt them instead).
				width={420}
				{...extra}
			/>,
		)
	}

	it('thins the labels of a compact frame and centers each under its bar', () => {
		// Below the compact width the band thins as it does at every width: each
		// label that has room draws, centered under its band.
		const { container } = longChart({ width: 360 })

		const ticks = [...(bySlot(container, 'chart-axis-x')?.querySelectorAll('text') ?? [])]

		expect(ticks.length).toBeGreaterThan(1)

		expect(ticks.every((tick) => tick.getAttribute('text-anchor') === 'middle')).toBe(true)
	})

	it('thins long labels by default instead of tilting them', () => {
		const { container } = longChart()

		// The frame width and the label length decide how many labels stay, so the case
		// asks for one or more.
		const ticks = nonEmpty(
			getSlot(container, 'chart-axis-x').querySelectorAll('text'),
			'x-axis label',
		)

		expect(ticks.length).toBeLessThan(LONG_CATEGORIES.length)

		expect(ticks.every((tick) => tick.getAttribute('transform') === null)).toBe(true)
	})

	it('tilts every label instead of thinning under rotate', () => {
		const { container } = longChart({ axes: { x: { tickLayout: 'rotate' } } })

		const ticks = [...(bySlot(container, 'chart-axis-x')?.querySelectorAll('text') ?? [])]

		expect(ticks).toHaveLength(LONG_CATEGORIES.length)

		expect(ticks.every((tick) => tick.getAttribute('transform')?.startsWith('rotate('))).toBe(true)
	})

	it('tilts every label under rotate in a compact frame too', () => {
		// Below the compact width the band thins as at every width, so rotate
		// applies there as well.
		const { container } = longChart({ width: 360, axes: { x: { tickLayout: 'rotate' } } })

		const ticks = [...getSlot(container, 'chart-axis-x').querySelectorAll('text')]

		expect(ticks).toHaveLength(LONG_CATEGORIES.length)

		expect(ticks.every((tick) => tick.getAttribute('transform')?.startsWith('rotate('))).toBe(true)
	})

	it('wraps every label under wrap in a compact frame too', () => {
		const { container } = renderUI(
			<BarChart
				aria-label="Plans by quarter"
				data={['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'].map((quarter, index) => ({
					plan: `${quarter} Plan`,
					total: (index + 1) * 10,
				}))}
				series={[{ xKey: 'plan', yKey: 'total', yName: 'Total' }]}
				width={360}
				axes={{ x: { tickLayout: 'wrap' } }}
			/>,
		)

		const ticks = [...getSlot(container, 'chart-axis-x').querySelectorAll('text')]

		expect(
			ticks.map((tick) => [...tick.querySelectorAll('tspan')].map((line) => line.textContent)),
		).toEqual(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'].map((quarter) => [quarter, 'Plan']))
	})

	it('wraps every label on its own lines instead of thinning under wrap', () => {
		// A wider frame, where each band holds its longest word.
		const { container } = longChart({ width: 640, axes: { x: { tickLayout: 'wrap' } } })

		const ticks = [...getSlot(container, 'chart-axis-x').querySelectorAll('text')]

		expect(
			ticks.map((tick) => [...tick.querySelectorAll('tspan')].map((line) => line.textContent)),
		).toEqual([
			['January', 'Sales'],
			['February', 'Sales'],
			['March', 'Sales'],
			['April', 'Sales'],
			// A short label keeps its words on one line.
			['May Sales'],
			['June Sales'],
		])

		expect(ticks.every((tick) => tick.getAttribute('transform') === null)).toBe(true)
	})

	it('thins flat under wrap when a word is wider than its band', () => {
		const wrap = longChart({ axes: { x: { tickLayout: 'wrap' } } })

		const thin = longChart()

		const labels = (container: HTMLElement) =>
			[...getSlot(container, 'chart-axis-x').querySelectorAll('text')].map(
				(tick) => tick.textContent,
			)

		expect(labels(wrap.container)).toEqual(labels(thin.container))

		expect(labels(wrap.container).length).toBeLessThan(LONG_CATEGORIES.length)
	})

	it('leaves labels on one line when they already fit, under wrap', () => {
		const { container } = renderUI(chart({ axes: { x: { tickLayout: 'wrap' } } }))

		const axis = getSlot(container, 'chart-axis-x')

		expect(axis.querySelectorAll('text')).toHaveLength(DATA.length)

		expect(axis.querySelectorAll('tspan')).toHaveLength(0)
	})

	it('leaves labels flat when they already fit, under rotate', () => {
		const { container } = renderUI(chart({ axes: { x: { tickLayout: 'rotate' } } }))

		const ticks = [...(bySlot(container, 'chart-axis-x')?.querySelectorAll('text') ?? [])]

		expect(ticks).toHaveLength(DATA.length)

		expect(ticks.every((tick) => tick.getAttribute('transform') === null)).toBe(true)
	})
})

describe('BarChart horizontal', () => {
	it('draws the same bars with the axes transposed', () => {
		const { container } = renderUI(chart({ orientation: 'horizontal' }))

		expect(barCount(container)).toBe(6)

		// Categories move to the left (y) axis, values to the bottom (x) axis.
		const categoryAxis = bySlot(container, 'chart-axis-y')

		expect(categoryAxis?.textContent).toContain('Q1')

		expect(categoryAxis?.textContent).toContain('Q3')

		const valueAxis = bySlot(container, 'chart-axis-x')

		expect(valueAxis?.textContent).not.toContain('Q1')

		expect(valueAxis?.textContent).toContain('80')

		// The category axis carries the zero baseline as a vertical rule; the value
		// axis stays line-free, its scale drawn by the gridlines alone.
		expect(categoryAxis?.querySelector('line')).not.toBeNull()

		expect(valueAxis?.querySelector('line')).toBeNull()
	})

	it('reads the band off the pointer y and lists the series in the tooltip', () => {
		const { container } = renderUI(chart({ orientation: 'horizontal' }))

		const hit = getSlot(container, 'chart-hit')

		// Frame coords add the plot origin (jsdom boxes sit at 0); (93, 18) lands the
		// pointer inside Q1's revenue bar, its band chosen by the y coordinate.
		fireEvent.pointerMove(hit, { clientX: 93, clientY: 18 })

		const tooltip = bySlot(container, 'tooltip-content')

		expect(tooltip?.textContent).toContain('Q1')

		expect(tooltip?.textContent).toContain('40')

		expect(tooltip?.textContent).toContain('24')

		// Past the value end of every bar in the row, the tooltip clears.
		fireEvent.pointerMove(hit, { clientX: 223, clientY: 18 })

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('keeps the bottom value labels inside the viewBox instead of clipping them', () => {
		const { container } = renderUI(chart({ orientation: 'horizontal' }))

		const svg = present<SVGSVGElement>(container.querySelector('svg'), 'svg')

		const width = Number((svg.getAttribute('viewBox') ?? '0 0 0 0').split(' ')[2])

		const labels = Array.from(getSlot(container, 'chart-axis-x').querySelectorAll('text'))

		expect(labels.length).toBeGreaterThan(0)

		// Each centered value label spans its x ± half its width; both edges must
		// fall within [0, width] or the SVG's overflow clips them.
		for (const label of labels) {
			const x = Number(label.getAttribute('x'))

			const half = ((label.textContent?.length ?? 0) * TICK_CHAR_WIDTH) / 2

			expect(x - half).toBeGreaterThanOrEqual(0)

			expect(x + half).toBeLessThanOrEqual(width)
		}
	})

	it('rules the value crosshair vertically down the value axis', () => {
		const { container } = renderUI(
			chart({ orientation: 'horizontal', crosshair: { x: true, y: false } }),
		)

		const hit = getSlot(container, 'chart-hit')

		fireEvent.pointerMove(hit, { clientX: 93, clientY: 18 })

		const line = bySlot(container, 'chart-crosshair-x')

		expect(line).not.toBeNull()

		// Transposed from vertical: the value rule now runs down y at a fixed x.
		const x = line?.getAttribute('x1')

		expect(line?.getAttribute('x2')).toBe(x)

		expect(Number(line?.getAttribute('y2'))).toBeGreaterThan(Number(line?.getAttribute('y1')))
	})
})

describe('BarChart hidden series after a series change', () => {
	const DATA = [
		{ w: 'W1', a: 1, b: 2, c: 3 },
		{ w: 'W2', a: 2, b: 3, c: 4 },
	]

	const ALL = [
		{ xKey: 'w', yKey: 'a', yName: 'A' },
		{ xKey: 'w', yKey: 'b', yName: 'B' },
		{ xKey: 'w', yKey: 'c', yName: 'C' },
	] as const

	it('keeps each series on or off when an earlier series leaves', () => {
		const onHiddenItemsChange = vi.fn()

		const { container, rerender } = renderUI(
			<BarChart
				aria-label="Series"
				data={DATA}
				series={[...ALL]}
				width={400}
				onHiddenItemsChange={onHiddenItemsChange}
			/>,
		)

		const b = allBySlot(container, 'chart-legend-item').find((el) => el.textContent === 'B')

		fireEvent.click(b as Element)

		expect(onHiddenItemsChange).toHaveBeenLastCalledWith(new Set(['b']))

		// The consumer drops A. B stays off, and C stays on.
		rerender(
			<BarChart
				aria-label="Series"
				data={DATA}
				series={[ALL[1], ALL[2]]}
				width={400}
				onHiddenItemsChange={onHiddenItemsChange}
			/>,
		)

		const pressed = Object.fromEntries(
			allBySlot(container, 'chart-legend-item').map((el) => [
				el.textContent,
				el.getAttribute('aria-pressed'),
			]),
		)

		expect(pressed).toEqual({ B: 'false', C: 'true' })

		// The set holds keys, so a move of B reports nothing new.
		expect(onHiddenItemsChange).toHaveBeenCalledTimes(1)
	})

	it('keeps a controlled set on the same series when the series list changes order', () => {
		const hiddenItems = new Set(['b'])

		const { container, rerender } = renderUI(
			<BarChart
				aria-label="Series"
				data={DATA}
				series={[...ALL]}
				width={400}
				hiddenItems={hiddenItems}
			/>,
		)

		const pressed = () =>
			Object.fromEntries(
				allBySlot(container, 'chart-legend-item').map((el) => [
					el.textContent,
					el.getAttribute('aria-pressed'),
				]),
			)

		expect(pressed()).toEqual({ A: 'true', B: 'false', C: 'true' })

		rerender(
			<BarChart
				aria-label="Series"
				data={DATA}
				series={[ALL[2], ALL[1], ALL[0]]}
				width={400}
				hiddenItems={hiddenItems}
			/>,
		)

		expect(pressed()).toEqual({ C: 'true', B: 'false', A: 'true' })
	})
})
