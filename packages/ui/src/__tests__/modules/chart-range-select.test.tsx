import { useState } from 'react'
import { describe, expect, vi } from 'vitest'
import { AreaChart } from '../../modules/chart/area-chart'
import { BarChart } from '../../modules/chart/bar-chart'
import { ComboChart } from '../../modules/chart/combo-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { hannou } from '../../recipes/kiso'
import {
	allBySlot,
	bySlot,
	expectAnnouncement,
	fireEvent,
	getSlot,
	renderUI,
	waitFor,
} from '../helpers'
import { it } from '../helpers/fake-clock'
import { CHART_RECEDE } from '../helpers/recede'

/**
 * The range select of the cartesian charts: a drag, or Shift with a key, draws a range of
 * categories, and `onCategoryRangeSelect` reports it once. The scroll of a real finger is in
 * `browser/coarse/chart-range-select-touch.test.tsx`.
 */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May'].map((month, at) => ({ month, a: 10 + at }))

const SERIES = [{ xKey: 'month' as const, yKey: 'a' as const, yName: 'A' }]

type SetupProps = Partial<Parameters<typeof BarChart<(typeof MONTHS)[number]>>[0]>

function setup(props: SetupProps = {}) {
	const onRange = vi.fn()

	const onClick = vi.fn()

	const chart = (data = MONTHS) => (
		<BarChart
			aria-label="Signups"
			data={data}
			series={SERIES}
			width={400}
			onCategoryRangeSelect={onRange}
			onCategoryClick={onClick}
			{...props}
		/>
	)

	const { container, rerender } = renderUI(chart())

	const hit = getSlot(container, 'chart-hit')

	const horizontal = props.orientation === 'horizontal'

	const extent = Number(hit.getAttribute(horizontal ? 'height' : 'width'))

	/** The pointer at the center of a category. jsdom gives the layer no box, so a point is an offset. */
	const at = (index: number, pointerType = 'mouse') => {
		const along = (extent / MONTHS.length) * (index + 0.5)

		return {
			pointerId: 1,
			isPrimary: true,
			button: 0,
			pointerType,
			clientX: horizontal ? 5 : along,
			clientY: horizontal ? along : 5,
		}
	}

	/** Presses at one category and moves to the next ones, with no release. */
	const drag = (from: number, to: number[], pointerType?: string) => {
		fireEvent.pointerDown(hit, at(from, pointerType))

		for (const index of to) fireEvent.pointerMove(hit, at(index, pointerType))
	}

	/** Lifts at a category, with the click that a browser sends after it. */
	const lift = (index: number, pointerType?: string) => {
		fireEvent.pointerUp(hit, at(index, pointerType))

		if (pointerType !== 'touch') fireEvent.click(hit, { ...at(index), detail: 1 })
	}

	const plot = getSlot(container, 'chart-plot')

	const press = (key: string, shiftKey = false) => fireEvent.keyDown(plot, { key, shiftKey })

	return { container, rerender, chart, hit, at, drag, lift, plot, press, onRange, onClick }
}

const mouse = { pointerType: 'mouse', count: 1 }

describe('chart range select with a pointer', () => {
	it('reports each category of a drag once, and not the click of its release', () => {
		const { drag, lift, onRange, onClick } = setup()

		drag(1, [2, 3])

		expect(onRange).not.toHaveBeenCalled()

		lift(3)

		expect(onRange).toHaveBeenCalledExactlyOnceWith(['Feb', 'Mar', 'Apr'], mouse)

		expect(onClick).not.toHaveBeenCalled()
	})

	it('keeps the order of the data on a drag back', () => {
		const { drag, lift, onRange } = setup()

		drag(3, [1])

		lift(1)

		expect(onRange).toHaveBeenCalledExactlyOnceWith(['Feb', 'Mar', 'Apr'], mouse)
	})

	it('stops at the ends of the plot', () => {
		const { drag, lift, onRange } = setup()

		drag(3, [20])

		lift(20)

		expect(onRange).toHaveBeenCalledExactlyOnceWith(['Apr', 'May'], mouse)
	})

	it('keeps a press that does not move a click, also after a drag', () => {
		const { drag, lift, onRange, onClick } = setup()

		drag(1, [2])

		lift(2)

		drag(4, [])

		lift(4)

		expect(onRange).toHaveBeenCalledTimes(1)

		expect(onClick).toHaveBeenCalledExactlyOnceWith('May', 4, mouse)
	})

	it('drops the range on Escape, with no report and no click', () => {
		const { container, drag, lift, onRange, onClick } = setup()

		drag(1, [3])

		expect(bySlot(container, 'chart-range')).toBeInTheDocument()

		fireEvent.keyDown(document.body, { key: 'Escape' })

		expect(bySlot(container, 'chart-range')).not.toBeInTheDocument()

		lift(3)

		expect(onRange).not.toHaveBeenCalled()

		expect(onClick).not.toHaveBeenCalled()
	})

	it('shows the band only while the range runs, and closes the tooltip and the crosshair', () => {
		const { container, hit, at, drag, lift } = setup({ crosshair: { snap: true } })

		fireEvent.pointerMove(hit, at(1))

		expect(document.querySelector('[data-slot="chart-tooltip-row"]')).toBeInTheDocument()

		expect(bySlot(container, 'chart-crosshair')).toBeInTheDocument()

		drag(1, [3])

		expect(getSlot(container, 'chart-range')).toBeInTheDocument()

		expect(document.querySelector('[data-slot="chart-tooltip-row"]')).not.toBeInTheDocument()

		expect(bySlot(container, 'chart-crosshair')).not.toBeInTheDocument()

		lift(3)

		expect(bySlot(container, 'chart-range')).not.toBeInTheDocument()
	})

	it('recedes the marks outside a range that runs, in place of the held selection', () => {
		const { container, press } = setup({ labels: { values: true }, selectedCategories: ['May'] })

		const receded = () =>
			allBySlot(container, 'chart-bar-label').map((label) =>
				label.getAttribute('class')?.includes(CHART_RECEDE),
			)

		expect(receded()).toEqual([true, true, true, true, false])

		press('ArrowRight')

		press('ArrowRight', true)

		expect(receded()).toEqual([false, false, true, true, true])
	})

	it('drops a range whose categories change under it', () => {
		const { drag, lift, rerender, chart, onRange } = setup()

		drag(1, [3])

		rerender(chart(MONTHS.slice(1)))

		lift(3)

		expect(onRange).not.toHaveBeenCalled()
	})

	it('keeps a range over new values of the same categories', () => {
		const { drag, lift, rerender, chart, onRange } = setup()

		drag(1, [2])

		rerender(chart(MONTHS.map((row) => ({ ...row, a: row.a + 1 }))))

		lift(2)

		expect(onRange).toHaveBeenCalledExactlyOnceWith(['Feb', 'Mar'], mouse)
	})

	it('selects with a sideways finger, and still picks with a tap', () => {
		const { drag, lift, onRange, onClick } = setup()

		drag(1, [2, 3], 'touch')

		lift(3, 'touch')

		expect(onRange).toHaveBeenCalledExactlyOnceWith(['Feb', 'Mar', 'Apr'], {
			pointerType: 'touch',
			count: 1,
		})

		expect(onClick).not.toHaveBeenCalled()

		drag(0, [], 'touch')

		lift(0, 'touch')

		expect(onClick).toHaveBeenCalledExactlyOnceWith('Jan', 0, { pointerType: 'touch', count: 1 })
	})

	it('draws no range from a finger that opened the menu', () => {
		const { hit, at, drag, lift, onRange } = setup()

		drag(1, [], 'touch')

		fireEvent.contextMenu(hit, at(1))

		fireEvent.pointerMove(hit, at(3, 'touch'))

		lift(3, 'touch')

		expect(onRange).not.toHaveBeenCalled()
	})

	it('takes a mouse but no finger on a horizontal chart', () => {
		const { drag, lift, onRange } = setup({ orientation: 'horizontal' })

		drag(1, [3], 'touch')

		lift(3, 'touch')

		expect(onRange).not.toHaveBeenCalled()

		drag(1, [3])

		lift(3)

		expect(onRange).toHaveBeenCalledTimes(1)
	})

	it.each(['hover', 'click'] as const)(
		'ignores the tap of a palm during a drag, with a tooltip on %s',
		(trigger) => {
			const { hit, at, drag, lift, onRange, onClick } = setup({ tooltip: { trigger } })

			drag(1, [2])

			fireEvent.pointerDown(hit, { ...at(4, 'touch'), pointerId: 2 })

			fireEvent.pointerUp(hit, { ...at(4, 'touch'), pointerId: 2 })

			fireEvent.pointerMove(hit, at(3))

			lift(3)

			expect(onRange).toHaveBeenCalledExactlyOnceWith(['Feb', 'Mar', 'Apr'], mouse)

			expect(onClick).not.toHaveBeenCalled()
		},
	)

	it('picks with a pen on a horizontal chart after a drag of the mouse', () => {
		const { drag, lift, onRange, onClick } = setup({ orientation: 'horizontal' })

		drag(1, [3])

		lift(3)

		drag(0, [], 'pen')

		lift(0, 'pen')

		expect(onRange).toHaveBeenCalledTimes(1)

		expect(onClick).toHaveBeenCalledTimes(1)
	})

	it('keeps the focus on the plot when Escape drops a drag', () => {
		const { drag, plot, press, onClick } = setup()

		plot.focus()

		press('ArrowRight')

		drag(1, [3])

		press('Escape')

		expect(plot).toHaveFocus()

		press('Enter')

		expect(onClick).toHaveBeenCalledTimes(1)
	})

	it('leaves a pen and the scroll of a finger to a horizontal chart', () => {
		const { hit, drag, lift, onRange } = setup({ orientation: 'horizontal' })

		expect(hit).not.toHaveClass(...hannou.drag.horizontal)

		drag(1, [3], 'pen')

		lift(3, 'pen')

		expect(onRange).not.toHaveBeenCalled()
	})

	it('covers the plot from edge to edge for each category', async () => {
		const { container, hit, drag } = setup()

		drag(0, [4])

		await waitFor(() =>
			expect(getSlot(container, 'chart-range')).toHaveAttribute('width', hit.getAttribute('width')),
		)

		expect(getSlot(container, 'chart-range')).toHaveAttribute('x', hit.getAttribute('x'))
	})

	it('works with no tooltip and no click callback', () => {
		const { drag, lift, onRange } = setup({ tooltip: false, onCategoryClick: undefined })

		drag(0, [1])

		lift(1)

		expect(onRange).toHaveBeenCalledExactlyOnceWith(['Jan', 'Feb'], mouse)
	})

	it('draws nothing with no range callback', () => {
		const { container, drag, lift, onClick } = setup({ onCategoryRangeSelect: undefined })

		drag(1, [3])

		expect(bySlot(container, 'chart-range')).not.toBeInTheDocument()

		lift(3)

		expect(onClick).toHaveBeenCalledTimes(1)
	})
})

describe('chart range select with the keyboard', () => {
	const key = { pointerType: 'keyboard', count: 1 }

	it('extends with Shift and an arrow, speaks each step, and reports on Enter', async () => {
		const { press, onRange, onClick } = setup()

		press('ArrowRight')

		press('ArrowRight')

		press('ArrowRight', true)

		press('ArrowRight', true)

		await expectAnnouncement('Feb to Apr, 3 selected')

		press('Enter')

		expect(onRange).toHaveBeenCalledExactlyOnceWith(['Feb', 'Mar', 'Apr'], key)

		expect(onClick).not.toHaveBeenCalled()
	})

	it('closes the tooltip of the cursor while the range runs', () => {
		const { press } = setup()

		press('ArrowRight')

		expect(document.querySelector('[data-slot="chart-tooltip-row"]')).toBeInTheDocument()

		press('ArrowRight', true)

		expect(document.querySelector('[data-slot="chart-tooltip-row"]')).not.toBeInTheDocument()
	})

	it('extends to an end with Shift and End', () => {
		const { press, onRange } = setup()

		press('ArrowRight')

		press('End', true)

		press(' ')

		expect(onRange).toHaveBeenCalledExactlyOnceWith(['Jan', 'Feb', 'Mar', 'Apr', 'May'], key)
	})

	it.each([
		['Escape', () => {}],
		['ArrowRight', () => {}],
		['Tab', (plot: HTMLElement) => fireEvent.blur(plot)],
	])('drops the range on %s', (name, then) => {
		const { container, plot, press, onRange } = setup()

		press('ArrowRight')

		press('ArrowRight', true)

		expect(bySlot(container, 'chart-range')).toBeInTheDocument()

		press(name)

		then(plot)

		expect(bySlot(container, 'chart-range')).not.toBeInTheDocument()

		expect(onRange).not.toHaveBeenCalled()
	})

	it('drops the range on Shift with an arrow of the value axis', () => {
		const { container, press } = setup()

		press('ArrowRight')

		press('ArrowRight', true)

		press('ArrowUp', true)

		expect(bySlot(container, 'chart-range')).not.toBeInTheDocument()
	})

	it('picks nothing with the repeats of the key that ends a range', () => {
		const { plot, press, onRange, onClick } = setup()

		press('ArrowRight')

		press('ArrowRight', true)

		press('Enter')

		fireEvent.keyDown(plot, { key: 'Enter', repeat: true })

		expect(onRange).toHaveBeenCalledTimes(1)

		expect(onClick).not.toHaveBeenCalled()
	})

	it('scrolls with a held Space, except with the one that ended a range', () => {
		const { plot, press } = setup({ onCategoryClick: undefined })

		const repeat = () => fireEvent.keyDown(plot, { key: ' ', repeat: true })

		press('ArrowRight')

		// `fireEvent` returns `false` for a canceled key.
		expect([press(' '), repeat()]).toEqual([true, true])

		press('ArrowRight', true)

		expect([press(' '), repeat()]).toEqual([false, false])
	})

	it('drops the range when the chart narrows to a sparkline', () => {
		const chart = (width: number) => (
			<LineChart
				aria-label="Signups"
				data={MONTHS}
				series={SERIES}
				width={width}
				onCategoryRangeSelect={() => {}}
			/>
		)

		const { container, rerender } = renderUI(chart(400))

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight', shiftKey: true })

		expect(bySlot(container, 'chart-range')).toBeInTheDocument()

		rerender(chart(100))

		expect(getSlot(container, 'chart')).toHaveAttribute('data-tier', 'spark')

		rerender(chart(400))

		expect(bySlot(container, 'chart-range')).not.toBeInTheDocument()
	})

	it.each([
		['no rows', []],
		['other rows', MONTHS.slice(1)],
	])('does not bring a range back after %s', (_, rows) => {
		const { container, press, rerender, chart } = setup()

		press('ArrowRight')

		press('ArrowRight', true)

		rerender(chart(rows))

		rerender(chart())

		expect(getSlot(container, 'chart-plot')).toBeInTheDocument()

		expect(bySlot(container, 'chart-range')).not.toBeInTheDocument()
	})

	it('keeps the cursor on the first Escape, so Enter then picks its category', () => {
		const { press, onClick } = setup()

		press('ArrowRight')

		press('ArrowRight', true)

		press('Escape')

		press('Enter')

		expect(onClick).toHaveBeenCalledExactlyOnceWith('Feb', 1, key)
	})
})

describe('held range', () => {
	it('shows no band on a chart with bars, whose marks recede', () => {
		const { container } = setup({ selectedCategories: ['Jan', 'Feb'] })

		expect(bySlot(container, 'chart-range')).not.toBeInTheDocument()
	})

	it.each([
		['shows the band on a combo chart of an area and a line', 'area', [], 1],
		['shows no band on a combo chart with bars', 'bar', [], 0],
		['shows the band on a combo chart whose bars are switched off', 'bar', ['a'], 1],
	] as const)('%s', (_, type, hiddenItems, bands) => {
		const { container } = renderUI(
			<ComboChart
				aria-label="Signups"
				data={MONTHS.map((row) => ({ ...row, b: row.a / 2 }))}
				series={[
					{ type, xKey: 'month', yKey: 'a', yName: 'A' },
					{ type: 'line', xKey: 'month', yKey: 'b', yName: 'B' },
				]}
				width={400}
				hiddenItems={new Set(hiddenItems)}
				selectedCategories={['Feb', 'Mar']}
				onCategoryRangeSelect={() => {}}
			/>,
		)

		expect(allBySlot(container, 'chart-range')).toHaveLength(bands)
	})

	it('speaks the state of the last category after Enter ends a range', async () => {
		function Picker() {
			const [selected, setSelected] = useState<readonly string[]>([])

			return (
				<BarChart
					aria-label="Signups"
					data={MONTHS}
					series={SERIES}
					width={400}
					selectedCategories={selected}
					onCategoryRangeSelect={setSelected}
				/>
			)
		}

		const { container } = renderUI(<Picker />)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight', shiftKey: true })

		await expectAnnouncement('Jan to Feb, 2 selected')

		fireEvent.keyDown(plot, { key: 'Enter' })

		await expectAnnouncement('Feb, A: 11, selected')
	})

	it('shows one band for each run of selected categories', () => {
		const onRange = vi.fn()

		const line = (selected: string[], ranged = true) => (
			<LineChart
				aria-label="Signups"
				data={MONTHS}
				series={SERIES}
				width={400}
				selectedCategories={selected}
				onCategoryRangeSelect={ranged ? onRange : undefined}
			/>
		)

		const { container, rerender } = renderUI(line(['Feb', 'Apr', 'Jan']))

		expect(allBySlot(container, 'chart-range')).toHaveLength(2)

		rerender(line(['Jan', 'Feb'], false))

		expect(allBySlot(container, 'chart-range')).toHaveLength(0)
	})

	it.each([
		['BarChart', BarChart],
		['LineChart', LineChart],
		['AreaChart', AreaChart],
	])('fills the band with the color of `selection` in %s', (_, Chart) => {
		const chart = (color?: string) => (
			<Chart
				aria-label="Signups"
				data={MONTHS}
				series={SERIES}
				width={400}
				selection={color === undefined ? undefined : { color }}
				onCategoryRangeSelect={() => {}}
			/>
		)

		const { container, rerender } = renderUI(chart())

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight', shiftKey: true })

		const band = getSlot(container, 'chart-range')

		expect(band).toHaveClass('fill-blue-600')

		// Faint, so the gridlines read through it. Forced colors draw its edge alone.
		expect(band).toHaveClass(
			'opacity-10',
			'dark:opacity-20',
			'forced-colors:opacity-100',
			'forced-colors:stroke-[Highlight]',
		)

		rerender(chart('violet'))

		expect(band).toHaveClass('fill-violet-600')

		rerender(chart('#e11d48'))

		expect(band).toHaveAttribute('fill', '#e11d48')

		expect(band).not.toHaveClass('fill-violet-600')
	})

	it('shows the range that runs in place of the held selection', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Signups"
				data={MONTHS}
				series={SERIES}
				width={400}
				selectedCategories={['Mar', 'May']}
				onCategoryRangeSelect={() => {}}
			/>,
		)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight', shiftKey: true })

		expect(allBySlot(container, 'chart-range')).toHaveLength(1)
	})

	it('holds the band after the app takes the range', () => {
		function Picker() {
			const [selected, setSelected] = useState<readonly string[]>([])

			return (
				<LineChart
					aria-label="Signups"
					data={MONTHS}
					series={SERIES}
					width={400}
					selectedCategories={selected}
					onCategoryRangeSelect={setSelected}
				/>
			)
		}

		const { container } = renderUI(<Picker />)

		const plot = getSlot(container, 'chart-plot')

		fireEvent.keyDown(plot, { key: 'ArrowRight' })

		fireEvent.keyDown(plot, { key: 'ArrowRight', shiftKey: true })

		const drawn = getSlot(container, 'chart-range').getAttribute('width')

		fireEvent.keyDown(plot, { key: 'Enter' })

		expect(getSlot(container, 'chart-range')).toHaveAttribute('width', drawn)
	})
})
