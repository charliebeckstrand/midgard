import { describe, expect, vi } from 'vitest'
import { AreaChart } from '../../modules/chart/area-chart'
import { BarChart } from '../../modules/chart/bar-chart'
import { DonutChart } from '../../modules/chart/donut-chart'
import {
	cartesianFocus,
	clampCursor,
	cursorPoint,
	cursorSeries,
	firstCursor,
	hasFocusTargets,
	moveCursor,
} from '../../modules/chart/engine/use-chart-keyboard'
import { HeatmapChart } from '../../modules/chart/heatmap-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { PieChart } from '../../modules/chart/pie-chart'
import { ScatterChart } from '../../modules/chart/scatter-chart'
import { SeatChart } from '../../modules/chart/seat-chart/seat-chart'
import {
	FIRST_WRITE_MS,
	act,
	allBySlot,
	bySlot,
	expectAnnouncement,
	fireEvent,
	getSlot,
	liveRegion,
	renderUI,
	waitFor,
} from '../helpers'
import { it, onFakeClock } from '../helpers/fake-clock'
import { KEY } from '../helpers/press'
import { CHART_RECEDE } from '../helpers/recede'
import { sizeHitLayer } from '../helpers/size-hit-layer'

// Category 0 carries two coincident points (a chart whose series overlap on the
// same value); the later categories separate them.
const TARGETS = cartesianFocus(
	[10, 20, 30],
	[
		[100, 100],
		[80, 60],
		[40, 40],
	],
	'vertical',
)

// A middle category with no finite value: a gap the cursor must step over.
const GAPPED = cartesianFocus([10, 20, 30], [[100], [], [40]], 'vertical')

describe('chart keyboard cursor', () => {
	it('reports whether any category is navigable', () => {
		expect(hasFocusTargets(TARGETS)).toBe(true)

		expect(hasFocusTargets({ points: [[], []] })).toBe(false)
	})

	it('opens on the first focusable category, skipping a leading gap', () => {
		expect(firstCursor(TARGETS)).toEqual({ category: 0, value: 0 })

		expect(firstCursor({ points: [[], [{ x: 20, y: 50 }]] })).toEqual({
			category: 1,
			value: 0,
		})

		expect(firstCursor({ points: [[]] })).toBeNull()
	})

	it('cycles every series value at a category, coincident points included', () => {
		// Category 0's two points share a value; cycling must still visit both, so a
		// chart whose series overlap steps through each rather than collapsing to one.
		const first = moveCursor({ category: 0, value: 0 }, 'ArrowDown', TARGETS, 'vertical')

		expect(first).toEqual({ handled: true, cursor: { category: 0, value: 1 } })

		const wrapped = moveCursor({ category: 0, value: 1 }, 'ArrowDown', TARGETS, 'vertical')

		expect(wrapped).toEqual({ handled: true, cursor: { category: 0, value: 0 } })

		// The reverse arrow cycles the other way across the same two points.
		expect(moveCursor({ category: 0, value: 0 }, 'ArrowUp', TARGETS, 'vertical')).toEqual({
			handled: true,
			cursor: { category: 0, value: 1 },
		})
	})

	it('steps the value cursor in screen order, not series order', () => {
		// Series order does not match screen order: index 0 sits at the top (y 20),
		// index 1 at the bottom (y 80), index 2 in the middle (y 50). ArrowDown must
		// descend the screen (top, middle, bottom) rather than walk the series list.
		const ranked = cartesianFocus([10], [[20, 80, 50]], 'vertical')

		expect(moveCursor({ category: 0, value: 0 }, 'ArrowDown', ranked, 'vertical').cursor).toEqual({
			category: 0,
			value: 2,
		})

		expect(moveCursor({ category: 0, value: 2 }, 'ArrowDown', ranked, 'vertical').cursor).toEqual({
			category: 0,
			value: 1,
		})

		// The bottom wraps back to the top, and ArrowUp climbs the same order.
		expect(moveCursor({ category: 0, value: 1 }, 'ArrowDown', ranked, 'vertical').cursor).toEqual({
			category: 0,
			value: 0,
		})

		expect(moveCursor({ category: 0, value: 1 }, 'ArrowUp', ranked, 'vertical').cursor).toEqual({
			category: 0,
			value: 2,
		})
	})

	it('walks categories with the band axis arrows, carrying the value lane', () => {
		expect(moveCursor({ category: 0, value: 1 }, 'ArrowRight', TARGETS, 'vertical')).toEqual({
			handled: true,
			cursor: { category: 1, value: 1 },
		})

		expect(moveCursor({ category: 1, value: 0 }, 'ArrowLeft', TARGETS, 'vertical')).toEqual({
			handled: true,
			cursor: { category: 0, value: 0 },
		})
	})

	it('clamps at the ends instead of wrapping the category axis', () => {
		expect(moveCursor({ category: 2, value: 0 }, 'ArrowRight', TARGETS, 'vertical')).toEqual({
			handled: true,
			cursor: { category: 2, value: 0 },
		})

		expect(moveCursor({ category: 0, value: 0 }, 'ArrowLeft', TARGETS, 'vertical')).toEqual({
			handled: true,
			cursor: { category: 0, value: 0 },
		})
	})

	it('steps over an empty category rather than landing on it', () => {
		expect(moveCursor({ category: 0, value: 0 }, 'ArrowRight', GAPPED, 'vertical')).toEqual({
			handled: true,
			cursor: { category: 2, value: 0 },
		})
	})

	it('jumps to the ends with Home and End', () => {
		expect(moveCursor({ category: 1, value: 0 }, 'Home', TARGETS, 'vertical').cursor).toEqual({
			category: 0,
			value: 0,
		})

		expect(moveCursor({ category: 0, value: 0 }, 'End', TARGETS, 'vertical').cursor).toEqual({
			category: 2,
			value: 0,
		})
	})

	it('clears on Escape and ignores keys it does not own', () => {
		expect(moveCursor({ category: 1, value: 0 }, 'Escape', TARGETS, 'vertical')).toEqual({
			handled: true,
			cursor: null,
		})

		expect(moveCursor({ category: 1, value: 0 }, 'a', TARGETS, 'vertical')).toEqual({
			handled: false,
			cursor: { category: 1, value: 0 },
		})
	})

	it('transposes the axes when the chart faces horizontally', () => {
		// Categories run down the side, so the vertical arrows walk them and the
		// horizontal arrows cycle the series values.
		expect(moveCursor({ category: 0, value: 0 }, 'ArrowDown', TARGETS, 'horizontal')).toEqual({
			handled: true,
			cursor: { category: 1, value: 0 },
		})

		expect(moveCursor({ category: 0, value: 0 }, 'ArrowRight', TARGETS, 'horizontal')).toEqual({
			handled: true,
			cursor: { category: 0, value: 1 },
		})
	})

	it('reads the stored anchor for a cursor, null past its range', () => {
		expect(cursorPoint({ category: 1, value: 0 }, TARGETS)).toEqual({ x: 20, y: 80 })

		expect(cursorPoint({ category: 1, value: 5 }, TARGETS)).toBeNull()
	})

	it('projects value points onto the frame, transposing with orientation', () => {
		expect(cartesianFocus([10], [[40]], 'vertical').points[0]?.[0]).toEqual({ x: 10, y: 40 })

		expect(cartesianFocus([10], [[40]], 'horizontal').points[0]?.[0]).toEqual({ x: 40, y: 10 })
	})

	it('carries the series map onto the targets, and omits it when empty', () => {
		const mapped = cartesianFocus([10, 20], [[100, 50], [80]], 'vertical', undefined, [[0, 1], [1]])

		expect(mapped.series).toEqual([[0, 1], [1]])

		// No map, or an empty one, leaves the field off: a chart whose stops name no series.
		expect(cartesianFocus([10], [[40]], 'vertical').series).toBeUndefined()

		expect(cartesianFocus([10], [[40]], 'vertical', undefined, []).series).toBeUndefined()
	})

	it('resolves the series a cursor sits on, null off any', () => {
		// The map names the series behind each stop; a gap at the second category has
		// already shifted its lone stop to the surviving series' index.
		const targets = cartesianFocus([10, 20], [[100, 50], [80]], 'vertical', undefined, [
			[0, 2],
			[2],
		])

		expect(cursorSeries({ category: 0, value: 0 }, targets)).toBe(0)

		expect(cursorSeries({ category: 0, value: 1 }, targets)).toBe(2)

		expect(cursorSeries({ category: 1, value: 0 }, targets)).toBe(2)

		// A cursor parked on a reference names no series, and a stop past the map (or a
		// chart carrying none) reads null, leaving the emphasis untouched.
		expect(cursorSeries({ category: 0, value: 0, reference: 0 }, targets)).toBeNull()

		expect(cursorSeries({ category: 0, value: 9 }, targets)).toBeNull()

		expect(cursorSeries({ category: 0, value: 0 }, TARGETS)).toBeNull()
	})

	it('snaps an out-of-range cursor back onto the targets', () => {
		expect(clampCursor({ category: 9, value: 9 }, TARGETS)).toEqual({ category: 2, value: 1 })

		// A cursor parked on a now-empty category falls to the first focusable one.
		expect(clampCursor({ category: 1, value: 0 }, GAPPED)).toEqual({ category: 0, value: 0 })
	})
})

// Three series, A B C from the top of the plot down. A has no value at the
// second category, so there B takes the first stop and C the second.
const THREE = cartesianFocus(
	[10, 20, 30],
	[
		[20, 50, 80],
		[50, 80],
		[20, 50, 80],
	],
	'vertical',
	undefined,
	[
		[0, 1, 2],
		[1, 2],
		[0, 1, 2],
	],
)

describe('chart keyboard cursor across a series gap', () => {
	/** The series under the cursor after each key in turn, from the first cursor. */
	function walk(keys: string[]): (number | null)[] {
		let cursor = firstCursor(THREE)

		return keys.map((key) => {
			cursor = moveCursor(cursor, key, THREE, 'vertical').cursor

			return cursor ? cursorSeries(cursor, THREE) : null
		})
	}

	it('keeps the series it sits on where an earlier series has a gap', () => {
		// Down onto B, then across the gap of A and on: the cursor stays on B.
		expect(walk(['ArrowDown', 'ArrowRight', 'ArrowRight'])).toEqual([1, 1, 1])

		// The reverse walk holds B too.
		expect(walk(['ArrowDown', 'End', 'ArrowLeft', 'ArrowLeft'])).toEqual([1, 1, 1, 1])
	})

	it('falls to the lane of a series with no stop, and returns to it after the gap', () => {
		// A has no stop at the second category, so the cursor reads the stop in its
		// lane there. It comes back to A where A has a value again.
		expect(walk(['ArrowRight', 'ArrowRight'])).toEqual([1, 0])
	})

	it('re-finds its series when a data change moves the lane of that series', () => {
		// The cursor sat on B in the second lane before A lost its value there.
		const cursor = clampCursor({ category: 1, value: 1, series: 1 }, THREE)

		expect(cursor && cursorSeries(cursor, THREE)).toBe(1)
	})
})

// One category, two series at y 20 and 80, and a reference line at y 50 sitting
// between them: the stop the cursor must reach along the value axis.
const REF = cartesianFocus([10], [[20, 80]], 'vertical', [50])

// Two categories carrying the same reference line, so band steps can slide along it.
const REF_SPAN = cartesianFocus(
	[10, 20],
	[
		[20, 80],
		[30, 70],
	],
	'vertical',
	[50],
)

describe('chart keyboard cursor with reference lines', () => {
	it('carries the reference positions onto the targets, and omits them without any', () => {
		expect(REF.references).toEqual([50])

		expect(cartesianFocus([10], [[20]], 'vertical').references).toBeUndefined()
	})

	it('enters at the first data point, never a reference line', () => {
		expect(firstCursor(REF)).toEqual({ category: 0, value: 0 })
	})

	it('steps onto a reference line in screen order, parking the cursor there', () => {
		// From the top series (y 20) the next stop down is the rule (y 50), not the
		// bottom series (y 80): the arrow steps the way it points, rule included.
		expect(moveCursor({ category: 0, value: 0 }, 'ArrowDown', REF, 'vertical')).toEqual({
			handled: true,
			cursor: { category: 0, value: 0, reference: 0 },
		})

		// Stepping past the rule lands on the bottom series, clearing the parking.
		expect(
			moveCursor({ category: 0, value: 0, reference: 0 }, 'ArrowDown', REF, 'vertical'),
		).toEqual({ handled: true, cursor: { category: 0, value: 1 } })

		// The reverse arrow climbs from the bottom series back onto the rule, keeping
		// the series lane it left so a later band step still has one.
		expect(moveCursor({ category: 0, value: 1 }, 'ArrowUp', REF, 'vertical')).toEqual({
			handled: true,
			cursor: { category: 0, value: 1, reference: 0 },
		})
	})

	it('reaches a reference line that coincides with a series value', () => {
		// The rule shares the series' value; the tie keeps both stops, series first,
		// so the coincident rule is still a step away rather than swallowed.
		const shared = cartesianFocus([10], [[50]], 'vertical', [50])

		expect(moveCursor({ category: 0, value: 0 }, 'ArrowDown', shared, 'vertical')).toEqual({
			handled: true,
			cursor: { category: 0, value: 0, reference: 0 },
		})
	})

	it('slides a parked reference along the band axis, keeping the series lane', () => {
		expect(
			moveCursor({ category: 0, value: 0, reference: 0 }, 'ArrowRight', REF_SPAN, 'vertical'),
		).toEqual({ handled: true, cursor: { category: 1, value: 0, reference: 0 } })
	})

	it('transposes the reference roving onto the horizontal value axis', () => {
		// Horizontal puts value on x, so the rule sits between the series along x and
		// the horizontal arrows (not the vertical ones) rove onto it.
		const horizontal = cartesianFocus([10], [[20, 80]], 'horizontal', [50])

		expect(moveCursor({ category: 0, value: 0 }, 'ArrowRight', horizontal, 'horizontal')).toEqual({
			handled: true,
			cursor: { category: 0, value: 0, reference: 0 },
		})

		// The vertical arrow steps the band instead, never touching the rule.
		expect(moveCursor({ category: 0, value: 0 }, 'ArrowDown', horizontal, 'horizontal')).toEqual({
			handled: true,
			cursor: { category: 0, value: 0 },
		})
	})

	it('drops a reference the targets no longer carry, keeping the series lane', () => {
		expect(clampCursor({ category: 0, value: 1, reference: 5 }, REF)).toEqual({
			category: 0,
			value: 1,
		})

		expect(clampCursor({ category: 0, value: 0, reference: 0 }, REF)).toEqual({
			category: 0,
			value: 0,
			reference: 0,
		})
	})

	it('reads no series anchor for a cursor parked on a reference line', () => {
		expect(cursorPoint({ category: 0, value: 0, reference: 0 }, REF)).toBeNull()

		expect(cursorPoint({ category: 0, value: 0 }, REF)).toEqual({ x: 10, y: 20 })
	})
})

const DATA = [
	{ week: 'W1', a: 10, b: 90 },
	{ week: 'W2', a: 30, b: 70 },
	{ week: 'W3', a: 50, b: 50 },
]

const SERIES = [
	{ xKey: 'week', yKey: 'a', yName: 'A' },
	{ xKey: 'week', yKey: 'b', yName: 'B' },
] as const

function line(extra?: Partial<Parameters<typeof LineChart<(typeof DATA)[number]>>[0]>) {
	return <LineChart aria-label="Signups" data={DATA} series={[...SERIES]} width={400} {...extra} />
}

describe('LineChart keyboard navigation', () => {
	it('makes the plot a single arrow-navigable tab stop', () => {
		const { container } = renderUI(line())

		expect(bySlot(container, 'chart-plot')).toHaveAttribute('tabindex', '0')

		// With no tooltip mounted there is nothing to answer the keyboard, so the
		// region stays a plain non-focusable role="img".
		const quiet = renderUI(line({ tooltip: false }))

		expect(bySlot(quiet.container, 'chart-plot')).not.toHaveAttribute('tabindex')
	})

	it('rings the plot inside its box, over the drawing', () => {
		const { container } = renderUI(line())

		const plot = bySlot(container, 'chart-plot')

		// `focus.overlay`: a box that clips, such as a dashboard tile, cuts the outset
		// `focus.ring`. The ring is on `::after`, so the grid lines do not cover it.
		expect(plot).toHaveClass('after:ring-inset', 'focus-visible:after:ring-2')

		expect(plot).not.toHaveClass('focus-visible:outline-offset-2')
	})

	it('sheds the readout tooltip and its keyboard cursor at the spark tier', () => {
		// Forced to a sparkline, the plot reveals its title veil on hover rather than
		// a data readout, so the tooltip stands down, and with nothing left for it to
		// answer, the region is no longer a keyboard tab stop either. The pointer path
		// mounts the same one tooltip, so gating its mount here covers hover too.
		const { container } = renderUI(line({ width: 140 }))

		expect(bySlot(container, 'chart')).toHaveAttribute('data-tier', 'spark')

		const plot = getSlot(container, 'chart-plot')

		expect(plot).not.toHaveAttribute('tabindex')

		// Driven from the keyboard all the same, no readout mounts: it left with the
		// chrome, so no pointer hover could raise it either.
		act(() => plot.focus())

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('holds the readout until the first arrow, then reads the first data point', () => {
		const { container } = renderUI(line())

		const plot = getSlot(container, 'chart-plot')

		// Focus alone rings the region without seizing the readout from the pointer.
		act(() => plot.focus())

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// The first arrow enters at the first point rather than stepping past it.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		const tip = bySlot(container, 'tooltip-content')

		expect(tip?.textContent).toContain('W1')

		expect(tip?.textContent).toContain('10')

		expect(tip?.textContent).toContain('90')
	})

	it('claims Escape only when it clears a readout, so an overlay around it can close', () => {
		const { container } = renderUI(line())

		const plot = getSlot(container, 'chart-plot')

		plot.focus()

		// `fireEvent` returns false for a press that a handler claimed with `preventDefault`.
		expect(fireEvent.keyDown(plot, { key: 'Escape' })).toBe(true)

		plot.focus()

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(fireEvent.keyDown(plot, { key: 'Escape' })).toBe(false)

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		expect(document.activeElement).not.toBe(plot)
	})

	it('walks categories with the arrow keys and clears on Escape', () => {
		const { container } = renderUI(line())

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('W1')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('W2')

		fireEvent.keyDown(plot, { key: 'End' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('W3')

		fireEvent.keyDown(plot, { key: 'Escape' })

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('leaves a key chord with Ctrl, Meta, or Alt to the browser', () => {
		const { container } = renderUI(line())

		const plot = getSlot(container, 'chart-plot')

		// The browser's own history and scroll keys. A claimed chord would move the
		// cursor and could block the browser.
		for (const modifier of ['ctrlKey', 'metaKey', 'altKey'] as const) {
			for (const key of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']) {
				expect(fireEvent.keyDown(plot, { key, [modifier]: true })).toBe(true)
			}
		}

		expect(bySlot(container, 'tooltip-content')).toBeNull()

		// Shift stays a plain press.
		expect(fireEvent.keyDown(plot, { key: 'ArrowRight', shiftKey: true })).toBe(false)
	})

	it('cycles the value crosshair through both series at a category', () => {
		const { container } = renderUI(line({ crosshair: { x: true, y: false } }))

		const plot = getSlot(container, 'chart-plot')

		// Enter at W1's first series point (a = 10).
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		const first = bySlot(container, 'chart-crosshair-x')?.getAttribute('y1')

		// Cycling reaches the second series' point (b = 90): a different height.
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		const second = bySlot(container, 'chart-crosshair-x')?.getAttribute('y1')

		expect(second).not.toBe(first)

		// One more press wraps back to the first series' point.
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(bySlot(container, 'chart-crosshair-x')?.getAttribute('y1')).toBe(first)
	})

	it('drops a parked crosshair when navigation switches off without a blur', () => {
		const { container, rerender } = renderUI(line({ crosshair: { x: true, y: false } }))

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'chart-crosshair-x')).not.toBeNull()

		// Drop the tooltip (and with it the tab stop) while focus stays in the
		// region, so no blur fires. The cursor's hover must clear rather than leaving
		// a rule stranded over now-unreadable marks.
		rerender(line({ crosshair: { x: true, y: false }, tooltip: false }))

		expect(bySlot(container, 'chart-crosshair-x')).toBeNull()
	})

	it('re-anchors a parked crosshair when the frame resizes', () => {
		const { container, rerender } = renderUI(line({ crosshair: { x: false, y: true }, width: 400 }))

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		const before = bySlot(container, 'chart-crosshair-y')?.getAttribute('x1')

		expect(before).toBeTruthy()

		// A width change moves the band positions; the parked band rule follows the
		// cursor's new anchor rather than holding the pixel it resolved to at width 400.
		rerender(line({ crosshair: { x: false, y: true }, width: 800 }))

		expect(bySlot(container, 'chart-crosshair-y')?.getAttribute('x1')).not.toBe(before)
	})

	it('keeps the readout on a category whose series share the same value', () => {
		// Both series carry identical data, so their points coincide; cycling must
		// still hold the category open rather than collapsing the two into nothing.
		const same = [
			{ week: 'W1', a: 40, b: 40 },
			{ week: 'W2', a: 80, b: 80 },
		]

		const { container } = renderUI(line({ data: same }))

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		// The second series' point sits at the same place, but the category stays put.
		const tip = bySlot(container, 'tooltip-content')

		expect(tip?.textContent).toContain('W1')

		expect(tip?.textContent).toContain('40')
	})

	it('emphasizes the series the cursor reads, dimming the other marks and its tooltip row', () => {
		const { container } = renderUI(line())

		const plot = getSlot(container, 'chart-plot')

		// The first arrow enters on the first series (A); the other series (B) recedes.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		const marks = allBySlot(container, 'chart-line-series')

		expect(marks[0]?.getAttribute('class')).not.toContain(CHART_RECEDE)

		expect(marks[1]?.getAttribute('class')).toContain(CHART_RECEDE)

		// The tooltip dims B's row against A's, mirroring the marks.
		const rows = allBySlot(container, 'chart-tooltip-row')

		expect(rows).toHaveLength(2)

		expect(rows[0]?.getAttribute('class')).not.toContain(CHART_RECEDE)

		expect(rows[1]?.getAttribute('class')).toContain(CHART_RECEDE)

		// Cycling the value axis onto B carries the emphasis with the cursor.
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		const stepped = allBySlot(container, 'chart-line-series')

		expect(stepped[0]?.getAttribute('class')).toContain(CHART_RECEDE)

		expect(stepped[1]?.getAttribute('class')).not.toContain(CHART_RECEDE)

		// Escape drops the emphasis with the readout: every series reads at full strength.
		fireEvent.keyDown(plot, { key: 'Escape' })

		const settled = allBySlot(container, 'chart-line-series')

		expect(settled).toHaveLength(2)

		for (const mark of settled) {
			expect(mark.getAttribute('class')).not.toContain(CHART_RECEDE)
		}
	})

	it('emphasizes the surviving series where a gap has shifted the stops', () => {
		// Series A has no value at W2, so W2's only stop is B; landing there must
		// emphasize B, proving the cursor's lane follows the series, not the slot.
		const gapped: { week: string; a?: number; b: number }[] = [
			{ week: 'W1', a: 10, b: 90 },
			{ week: 'W2', b: 70 },
		]

		const { container } = renderUI(
			<LineChart
				aria-label="Signups"
				data={gapped}
				series={[
					{ xKey: 'week', yKey: 'a', yName: 'A' },
					{ xKey: 'week', yKey: 'b', yName: 'B' },
				]}
				width={400}
			/>,
		)

		const plot = getSlot(container, 'chart-plot')

		// Enter at W1's series A, then step the band to W2 where only B has a stop.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		const marks = allBySlot(container, 'chart-line-series')

		// B (index 1) reads as active; A (index 0) recedes: the series map held its line.
		expect(marks[0]?.getAttribute('class')).toContain(CHART_RECEDE)

		expect(marks[1]?.getAttribute('class')).not.toContain(CHART_RECEDE)
	})

	it('holds the emphasis on its series across a gap in an earlier series', () => {
		// A sits on top, B in the middle, and C at the bottom. A has no value at W2.
		const gapped: { week: string; a?: number; b: number; c: number }[] = [
			{ week: 'W1', a: 90, b: 50, c: 10 },
			{ week: 'W2', b: 50, c: 10 },
			{ week: 'W3', a: 90, b: 50, c: 10 },
		]

		const { container } = renderUI(
			<LineChart
				aria-label="Signups"
				data={gapped}
				series={[
					{ xKey: 'week', yKey: 'a', yName: 'A' },
					{ xKey: 'week', yKey: 'b', yName: 'B' },
					{ xKey: 'week', yKey: 'c', yName: 'C' },
				]}
				width={400}
			/>,
		)

		const plot = getSlot(container, 'chart-plot')

		/** The index of each series mark that reads at full strength. */
		const lit = () =>
			allBySlot(container, 'chart-line-series').flatMap((mark, index) =>
				mark.getAttribute('class')?.includes(CHART_RECEDE) ? [] : [index],
			)

		// Enter on A at W1, and step down onto B.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(lit()).toEqual([1])

		// Across the gap of A at W2, and on to W3: B keeps the emphasis each step.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(lit()).toEqual([1])

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(lit()).toEqual([1])
	})

	it('claims Escape when it clears a readout that a click pinned', () => {
		const { container } = renderUI(
			line({ tooltip: { trigger: 'click' }, crosshair: { x: false, y: true, snap: true } }),
		)

		const plot = getSlot(container, 'chart-plot')

		// A click pins the readout of W1, and the plot takes the focus.
		fireEvent.click(getSlot(container, 'chart-hit'), { clientX: 62, clientY: 100 })

		plot.focus()

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('W1')

		// Escape clears the pinned readout, so it claims the press, and an overlay
		// around the chart stays open.
		expect(fireEvent.keyDown(plot, { key: 'Escape' })).toBe(false)

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})
})

describe('LineChart keyboard cursor under a pointer', () => {
	it('leaves the readout of a still pointer when the data changes', () => {
		const snap = { x: false, y: true, snap: true }

		const { container, rerender } = renderUI(line({ data: WEEKS, crosshair: snap }))

		const plot = getSlot(container, 'chart-plot')

		// The keyboard reads W1, then the pointer comes to rest on W5.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('W1')

		// jsdom gives each box a zero size, so give the hit layer the size of the
		// plot. A data change then re-reads the still pointer inside the layer.
		const hit = getSlot(container, 'chart-hit')

		const { width, height } = sizeHitLayer(hit)

		fireEvent.pointerEnter(hit, { clientX: width - 2, clientY: height / 2 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('W5')

		// A data change moves the point of W1 under the keyboard cursor. The pointer
		// holds the readout, so the readout stays on W5.
		const ticked = WEEKS.map((row) => (row.week === 'W1' ? { ...row, a: 20 } : row))

		rerender(line({ data: ticked, crosshair: snap }))

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('W5')
	})

	it('drops the recede of a parked rule when the rule goes', () => {
		const rule = [{ value: 50, label: 'Target' }]

		const { container, rerender } = renderUI(line({ references: rule }))

		const plot = getSlot(container, 'chart-plot')

		const receded = () =>
			getSlot(container, 'chart-marks').getAttribute('class')?.includes(CHART_RECEDE) ?? false

		// Up the screen from A at 10, the rule at 50 is the next stop. The cursor
		// parks on it, and the marks recede.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowUp' })

		expect(receded()).toBe(true)

		// The pointer takes the readout, so the cursor does not re-anchor.
		const hit = getSlot(container, 'chart-hit')

		const { width, height } = sizeHitLayer(hit)

		fireEvent.pointerEnter(hit, { clientX: width / 2, clientY: height / 2 })

		// With no rule left, nothing recedes the marks.
		rerender(line({ references: [] }))

		expect(receded()).toBe(false)
	})
})

const WEEKS = [
	{ week: 'W1', a: 10, b: 90 },
	{ week: 'W2', a: 30, b: 70 },
	{ week: 'W3', a: 50, b: 50 },
	{ week: 'W4', a: 60, b: 40 },
	{ week: 'W5', a: 70, b: 20 },
]

describe('LineChart keyboard announcements', () => {
	// The first text of a new region waits for a frame and a delay.
	onFakeClock()

	it('speaks the readout of each point that an arrow key moves the cursor onto', async () => {
		const { container } = renderUI(line())

		const plot = getSlot(container, 'chart-plot')

		// The tooltip is `aria-hidden`, so the live region carries the readout.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('W1, A: 10')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('W2, A: 30')

		// The value axis steps to the other series, and the text follows it.
		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		await expectAnnouncement('W2, B: 70')

		expect(liveRegion()).toHaveAttribute('aria-atomic', 'true')
	})

	it('speaks nothing for a pointer hover', async ({ clock }) => {
		const { container } = renderUI(line({ crosshair: { x: false, y: true, snap: true } }))

		const hit = getSlot(container, 'chart-hit')

		const { width, height } = sizeHitLayer(hit)

		fireEvent.pointerEnter(hit, { clientX: width - 2, clientY: height / 2 })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('W3')

		// The check waits past the first write of the announcer (`FIRST_WRITE_MS`).
		await act(async () => {})

		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()?.textContent ?? '').toBe('')
	})
})

describe('LineChart keyboard announcements on a reference line', () => {
	// The first text of a new region waits for a frame and a delay.
	onFakeClock()

	it('speaks the label and the value of a rule that a key moves the cursor onto', async () => {
		const { container } = renderUI(line({ references: [{ value: 50, label: 'Target' }] }))

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await expectAnnouncement('W1, A: 10')

		// Up the screen from A at 10, the rule at 50 comes before B at 90.
		fireEvent.keyDown(plot, { key: 'ArrowUp' })

		await expectAnnouncement('Target: 50')

		// A band step slides the parked rule along. The rule reads the same, so it
		// speaks nothing new.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		await act(async () => {})

		expect(liveRegion()?.textContent).toBe('Target: 50')
	})

	it('speaks the value alone for a rule with no label', async () => {
		const { container } = renderUI(line({ references: [{ value: 50 }] }))

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowUp' })

		await waitFor(() => expect(liveRegion()?.textContent).toBe('50'))
	})
})

describe('LineChart keyboard cursor after a data change', () => {
	it('drops a cursor that a shorter data set leaves past its end', () => {
		const { container, rerender } = renderUI(
			line({ data: WEEKS, crosshair: { x: false, y: true } }),
		)

		const plot = getSlot(container, 'chart-plot')

		plot.focus()

		fireEvent.keyDown(plot, { key: 'End' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('W5')

		// The focus stays on the plot while the data drops to three categories.
		rerender(line({ data: WEEKS.slice(0, 3), crosshair: { x: false, y: true } }))

		// The readout closes or names a category that still exists. It must not
		// read the series names with no category and no values.
		const tip = bySlot(container, 'tooltip-content')

		expect(tip?.textContent ?? null).toBeOneOf([null, expect.stringMatching(/W[123]/)])
	})

	it('moves the series emphasis with the value lane when a series loses its point', () => {
		const { container, rerender } = renderUI(
			line({ data: WEEKS, crosshair: { x: true, y: false } }),
		)

		const plot = getSlot(container, 'chart-plot')

		plot.focus()

		// End parks the cursor on W5, in the lane of series A.
		fireEvent.keyDown(plot, { key: 'End' })

		const lit = () =>
			allBySlot(container, 'chart-tooltip-row').find((row) => !row.className.includes(CHART_RECEDE))
				?.textContent

		expect(lit()).toContain('A')

		const before = bySlot(container, 'chart-crosshair-x')?.getAttribute('y1')

		// Series A has no point at W5 now, so the lane re-anchors on the point of B.
		const gapped = WEEKS.map((row) => (row.week === 'W5' ? { ...row, a: Number.NaN } : row))

		rerender(line({ data: gapped, crosshair: { x: true, y: false } }))

		expect(bySlot(container, 'chart-crosshair-x')?.getAttribute('y1')).not.toBe(before)

		// The emphasized tooltip row follows the anchor to B.
		expect(lit()).toContain('B')
	})
})

describe('AreaChart keyboard navigation', () => {
	it('makes a stacked area chart focusable and reads its stacked values', () => {
		// Stacked columns read as one whole, so the pointer tooltip floats free; the
		// keyboard still needs a stop per band, so a stacked chart stays navigable.
		const stacked = [
			{ week: 'W1', a: 40, b: 30 },
			{ week: 'W2', a: 80, b: 20 },
		]

		const { container } = renderUI(
			<AreaChart aria-label="Stacked" data={stacked} series={[...SERIES]} width={400} stacked />,
		)

		const plot = getSlot(container, 'chart-plot')

		expect(plot).toHaveAttribute('tabindex', '0')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		const tip = bySlot(container, 'tooltip-content')

		expect(tip?.textContent).toContain('W1')

		expect(tip?.textContent).toContain('40')

		expect(tip?.textContent).toContain('30')
	})
})

const SLICES = [
	{ label: 'North', value: 40 },
	{ label: 'South', value: 30 },
	{ label: 'East', value: 20 },
]

const SLICE_SERIES = [{ xKey: 'label', yKey: 'value', yName: 'Share' }] as const

describe('PieChart and DonutChart keyboard navigation', () => {
	it('walks a pie chart through its slices with the arrow keys', () => {
		const { container } = renderUI(
			<PieChart aria-label="Share" data={SLICES} series={[...SLICE_SERIES]} width={400} />,
		)

		const plot = getSlot(container, 'chart-plot')

		expect(plot).toHaveAttribute('tabindex', '0')

		// The first arrow reads the first slice; the next steps to the following one.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('North')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('South')

		fireEvent.keyDown(plot, { key: 'Escape' })

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	// A slice is one stop and a pie has no value axis, so the vertical arrows
	// walk the slices too: Down goes forward and Up goes back.
	it('walks a pie chart through its slices with the vertical arrows', () => {
		const { container } = renderUI(
			<PieChart aria-label="Share" data={SLICES} series={[...SLICE_SERIES]} width={400} />,
		)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('North')

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('South')

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('East')

		fireEvent.keyDown(plot, { key: 'ArrowUp' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('South')
	})

	it('makes a donut chart focusable on the same slice anchors', () => {
		const { container } = renderUI(
			<DonutChart aria-label="Share" data={SLICES} series={[...SLICE_SERIES]} width={400} />,
		)

		const plot = getSlot(container, 'chart-plot')

		expect(plot).toHaveAttribute('tabindex', '0')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('North')
	})
})

/** A chamber with an empty group between two groups that hold seats. */
const SEAT_GROUPS = [
	{ seats: 47, color: 'blue', label: 'Democrats' },
	{ seats: 0, color: 'green', label: 'Greens' },
	{ seats: 53, color: 'red', label: 'Republicans' },
] as const

describe('SeatChart keyboard navigation', () => {
	it('makes the plot one tab stop and walks the groups with the arrow keys', () => {
		const { container } = renderUI(
			<SeatChart aria-label="Senate seats" groups={[...SEAT_GROUPS]} width={400} height={240} />,
		)

		const plot = getSlot(container, 'chart-plot')

		expect(plot).toHaveAttribute('tabindex', '0')

		// The first arrow reads the first group, at its middle seat.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Democrats')

		// The empty group has no stop, so the next arrow skips it.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		const readout = bySlot(container, 'tooltip-content')?.textContent

		expect(readout).toContain('Republicans')

		expect(readout).not.toContain('Greens')

		fireEvent.keyDown(plot, { key: 'ArrowLeft' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Democrats')

		fireEvent.keyDown(plot, { key: 'Escape' })

		expect(bySlot(container, 'tooltip-content')).toBeNull()
	})

	it('reads the seats of each group in its readout', () => {
		const { container } = renderUI(
			<SeatChart aria-label="Senate seats" groups={[...SEAT_GROUPS]} width={400} height={240} />,
		)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('47')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('53')
	})

	it('walks the groups with the vertical arrows too, as a pie does', () => {
		const { container } = renderUI(
			<SeatChart aria-label="Senate seats" groups={[...SEAT_GROUPS]} width={400} height={240} />,
		)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		fireEvent.keyDown(plot, { key: 'ArrowDown' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Republicans')

		fireEvent.keyDown(plot, { key: 'ArrowUp' })

		expect(bySlot(container, 'tooltip-content')?.textContent).toContain('Democrats')
	})
})

describe('chart keyboard activation', () => {
	it('fires onCategoryClick for the focused category on Enter and on Space', () => {
		const onCategoryClick = vi.fn()

		const { container } = renderUI(
			<BarChart
				aria-label="Signups"
				data={DATA}
				series={[...SERIES]}
				width={400}
				onCategoryClick={onCategoryClick}
			/>,
		)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		// `fireEvent` returns false for a press that a handler claimed with `preventDefault`.
		expect(fireEvent.keyDown(plot, { key: 'Enter' })).toBe(false)

		expect(onCategoryClick).toHaveBeenLastCalledWith('W2', 1, KEY)

		expect(fireEvent.keyDown(plot, { key: ' ' })).toBe(false)

		expect(onCategoryClick).toHaveBeenCalledTimes(2)

		expect(onCategoryClick).toHaveBeenLastCalledWith('W2', 1, KEY)
	})

	it('fires nothing before the first arrow places the cursor', () => {
		const onCategoryClick = vi.fn()

		const { container } = renderUI(
			<BarChart
				aria-label="Signups"
				data={DATA}
				series={[...SERIES]}
				width={400}
				onCategoryClick={onCategoryClick}
			/>,
		)

		fireEvent.keyDown(getSlot(container, 'chart-plot'), { key: 'Enter' })

		expect(onCategoryClick).not.toHaveBeenCalled()
	})

	it('leaves Enter and Space to the browser on a chart with no click callback', () => {
		const { container } = renderUI(line())

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		// The page scrolls on Space.
		expect(fireEvent.keyDown(plot, { key: ' ' })).toBe(true)

		expect(fireEvent.keyDown(plot, { key: 'Enter' })).toBe(true)
	})

	it('fires a heatmap onCellClick for the focused cell', () => {
		const onCellClick = vi.fn()

		const { container } = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={[
					{ day: 'Mon', hour: '9', commits: 1 },
					{ day: 'Mon', hour: '10', commits: 9 },
					{ day: 'Tue', hour: '9', commits: 5 },
					{ day: 'Tue', hour: '10', commits: 2 },
				]}
				series={[{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: ['#fff', '#000'] }]}
				width={400}
				onCellClick={onCellClick}
			/>,
		)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: ' ' })

		expect(onCellClick).toHaveBeenCalledWith({ x: '10', y: 'Mon' }, [0, 1], KEY)
	})

	it('keeps the tab stop and fires the click with the tooltip off', async ({ clock }) => {
		const onCategoryClick = vi.fn()

		const onCellClick = vi.fn()

		const pie = renderUI(
			<PieChart
				aria-label="Share"
				data={SLICES}
				series={[...SLICE_SERIES]}
				width={400}
				tooltip={false}
				onCategoryClick={onCategoryClick}
			/>,
		)

		const heatmap = renderUI(
			<HeatmapChart
				aria-label="Commits"
				data={[
					{ day: 'Mon', hour: '9', commits: 1 },
					{ day: 'Mon', hour: '10', commits: 9 },
				]}
				series={[{ xKey: 'hour', yKey: 'day', colorKey: 'commits', colorRange: ['#fff', '#000'] }]}
				width={400}
				tooltip={false}
				onCellClick={onCellClick}
			/>,
		)

		const piePlot = getSlot(pie.container, 'chart-plot')

		const heatmapPlot = getSlot(heatmap.container, 'chart-plot')

		expect(piePlot).toHaveAttribute('tabindex', '0')

		expect(heatmapPlot).toHaveAttribute('tabindex', '0')

		fireEvent.keyDown(piePlot, { key: 'ArrowRight' })

		fireEvent.keyDown(piePlot, { key: 'ArrowRight' })

		// The tooltip is off, so the live region alone names the slice under the cursor.
		// Its first text lands after `FIRST_WRITE_MS`.
		await clock.advance(FIRST_WRITE_MS)

		expect(liveRegion()).toHaveTextContent(/South/)

		fireEvent.keyDown(piePlot, { key: 'Enter' })

		expect(onCategoryClick).toHaveBeenCalledWith('South', 1, KEY)

		fireEvent.keyDown(heatmapPlot, { key: 'ArrowRight' })

		fireEvent.keyDown(heatmapPlot, { key: ' ' })

		expect(onCellClick).toHaveBeenCalledWith({ x: '9', y: 'Mon' }, [0, 0], KEY)
	})

	it('fires a scatter onPointClick for the focused point, by its data row', () => {
		const onPointClick = vi.fn()

		const { container } = renderUI(
			<ScatterChart
				aria-label="Dwell against distance"
				data={[
					{ distance: 12, dwell: 34 },
					{ distance: 48, dwell: 18 },
					{ distance: 30, dwell: 25 },
				]}
				series={[{ xKey: 'distance', yKey: 'dwell', yName: 'Dwell' }]}
				width={480}
				onPointClick={onPointClick}
			/>,
		)

		const plot = getSlot(container, 'chart-plot')

		// The columns run in x order, so the second column is the third row.
		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'Enter' })

		expect(onPointClick).toHaveBeenCalledWith({ series: 0, datum: 2 }, KEY)
	})
})
