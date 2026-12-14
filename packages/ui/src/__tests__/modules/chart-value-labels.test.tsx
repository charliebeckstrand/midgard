import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { AreaChart } from '../../modules/chart/area-chart'
import { ComboChart } from '../../modules/chart/combo-chart'
import { LineChart } from '../../modules/chart/line-chart'
import { allBySlot, bySlot, fireEvent, renderUI } from '../helpers'
import { FLOAT } from '../helpers/geometry/tolerance'

describe('LineChart value labels', () => {
	it('keeps each label node through a resize', () => {
		// A resize moves the labels, and the data stays. A label keyed on its
		// position mounted again at each width, and an animated one faded out and
		// in: it blinked on each resize.
		const chart = (width: number) => (
			<LineChart
				aria-label="Revenue by month"
				data={[
					{ month: 'Jan', revenue: 40 },
					{ month: 'Feb', revenue: 90 },
					{ month: 'Mar', revenue: 65 },
				]}
				series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
				width={width}
				animate
				labels={{ extremes: true }}
			/>
		)

		const { container, rerender } = renderUI(chart(400))

		const peak = () =>
			allBySlot(container, 'chart-value-label').find((node) => node.textContent === '90')

		const before = peak()

		const x = before?.getAttribute('x')

		rerender(chart(520))

		expect(peak()).toBe(before)

		expect(peak()?.getAttribute('x')).not.toBe(x)
	})

	it('renders the selective labels over the marks', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Revenue by month"
				data={[
					{ month: 'Jan', revenue: 40 },
					{ month: 'Feb', revenue: 90 },
					{ month: 'Mar', revenue: 65 },
				]}
				series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
				width={400}
				labels={{ extremes: true }}
			/>,
		)

		const drawn = allBySlot(container, 'chart-value-label').map((node) => node.textContent)

		// The peak (90) and trough (40) are labeled; the middle point is not.
		expect(drawn).toContain('90')

		expect(drawn).toContain('40')

		expect(drawn).not.toContain('65')
	})

	it('keeps the extreme labels on their natural sides through the reserved headroom', () => {
		// Both raw extremes land exactly on nice tick steps, so without the
		// reserved headroom each would touch its plot edge and flip onto the
		// line. The reservation clears the flip threshold with slack: the peak's
		// label stays above the peak and the trough's below the trough, and a
		// resize never dances them across the boundary.
		const { container } = renderUI(
			<LineChart
				aria-label="Revenue by month"
				data={[
					{ month: 'Jan', revenue: 40 },
					{ month: 'Feb', revenue: 90 },
					{ month: 'Mar', revenue: 65 },
				]}
				series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
				width={400}
				points
				labels={{ extremes: true }}
			/>,
		)

		const labels = allBySlot(container, 'chart-value-label')

		const y = (text: string) =>
			Number(labels.find((node) => node.textContent === text)?.getAttribute('y'))

		const points = allBySlot(container, 'chart-point').map((node) =>
			Number(node.getAttribute('cy')),
		)

		const [troughY, peakY] = [points[0] as number, points[1] as number]

		expect(y('90')).toBeLessThan(peakY)

		expect(y('40')).toBeGreaterThan(troughY)
	})

	it('keeps a first-point label at the domain ceiling above its point', () => {
		// Endpoints reserve headroom too: the first value is also the data max
		// and lands exactly on the nice tick ceiling, without the reservation
		// its label would clip the plot top and flip below, onto the descending
		// line.
		const { container } = renderUI(
			<LineChart
				aria-label="Revenue by month"
				data={[
					{ month: 'Jan', revenue: 90 },
					{ month: 'Feb', revenue: 40 },
					{ month: 'Mar', revenue: 60 },
				]}
				series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
				width={400}
				points
				labels={{ endpoints: true }}
			/>,
		)

		const first = allBySlot(container, 'chart-value-label').find(
			(node) => node.textContent === '90',
		)

		const firstPoint = allBySlot(container, 'chart-point')[0]

		expect(Number(first?.getAttribute('y'))).toBeLessThan(Number(firstPoint?.getAttribute('cy')))
	})

	it('labels reference rules with their label when references is on', () => {
		const { container } = renderUI(
			<LineChart
				aria-label="Revenue by month against a target"
				data={[
					{ month: 'Jan', revenue: 40 },
					{ month: 'Feb', revenue: 90 },
					{ month: 'Mar', revenue: 65 },
				]}
				series={[{ xKey: 'month', yKey: 'revenue', yName: 'Revenue' }]}
				width={400}
				references={[{ value: 70, label: 'Target' }]}
				labels={{ extremes: true, references: true }}
			/>,
		)

		// The point labels still draw for the extremes...
		const points = allBySlot(container, 'chart-value-label').map((node) => node.textContent)

		expect(points).toContain('90')

		expect(points).toContain('40')

		// ...and the reference rule now carries its own standing label: its name, then its value.
		expect(bySlot(container, 'chart-reference-label')?.textContent).toBe('Target70')
	})
})

describe('LineChart value labels at the axis floor', () => {
	it.each([160, 180, 200, 240, 280, 320])(
		'draws the floor rule on the lowest gridline, never a few px under it (height %i)',
		(height) => {
			// The trough label needs room under the trough. The floor makes that
			// room by whole steps, so the lowest gridline and the category axis
			// rule are one line.
			const { container } = renderUI(
				<LineChart
					aria-label="Revenue change by month"
					data={[
						{ month: 'Jan', delta: 12 },
						{ month: 'Feb', delta: -6 },
						{ month: 'Mar', delta: 9 },
						{ month: 'Apr', delta: -14 },
						{ month: 'May', delta: 18 },
						{ month: 'Jun', delta: 7 },
					]}
					series={[{ xKey: 'month', yKey: 'delta', yName: 'Change' }]}
					width={360}
					height={height}
					points
					labels={{ endpoints: true, extremes: true }}
				/>,
			)

			const rule = Number(
				bySlot(container, 'chart-axis-x')?.querySelector('line')?.getAttribute('y1'),
			)

			const grid = [...container.querySelectorAll('[data-slot="chart-grid-lines"] line')].map(
				(line) => Number(line.getAttribute('y1')),
			)

			// A short axis thins its ticks from zero, so the floor can lie between
			// two kept ticks. It then lies a whole tick step under the lowest
			// gridline, at least half the gap of two gridlines, not a few px.
			const lowest = Math.max(...grid)

			const sorted = [...grid].sort((a, b) => a - b)

			const gap = Math.min(...sorted.slice(1).map((y, index) => y - (sorted[index] as number)))

			if (lowest !== rule) expect(rule - lowest).toBeGreaterThanOrEqual(gap / 2 - FLOAT)

			const drawn = allBySlot(container, 'chart-value-label').map((node) => node.textContent)

			expect(drawn).toContain('-14')

			expect(drawn).toContain('18')
		},
	)
})

describe('AreaChart stacked value labels', () => {
	it('labels each stacked category by its own value across a gap', () => {
		const { container } = renderUI(
			<AreaChart
				aria-label="Signups by week"
				data={[
					{ week: 'W1', a: undefined },
					{ week: 'W2', a: 10 },
					{ week: 'W3', a: 20 },
				]}
				series={[{ xKey: 'week', yKey: 'a', yName: 'A' }]}
				stacked
				width={400}
				labels={{ endpoints: true }}
			/>,
		)

		const drawn = allBySlot(container, 'chart-value-label').map((node) => node.textContent)

		// The right-edge endpoint reads its own value (20), not the 0 the gap-shift
		// bug left there; the leading gap takes no label.
		expect(drawn).toContain('20')

		expect(drawn).not.toContain('0')
	})
})

describe('AreaChart value-label headroom', () => {
	it('keeps the extreme labels on their natural sides, above the peak', () => {
		const { container } = renderUI(
			<AreaChart
				aria-label="Revenue"
				width={400}
				points
				labels={{ extremes: true }}
				data={[
					{ m: 'Jan', r: 40 },
					{ m: 'Feb', r: 100 },
					{ m: 'Mar', r: 65 },
				]}
				series={[{ xKey: 'm', yKey: 'r', yName: 'Revenue' }]}
			/>,
		)

		const label = allBySlot(container, 'chart-value-label').find((n) => n.textContent === '100')

		const peak = allBySlot(container, 'chart-point')[1]

		expect(Number(label?.getAttribute('y'))).toBeLessThan(Number(peak?.getAttribute('cy')))
	})
})

describe('value-label headroom with a series hidden from the legend', () => {
	// Two series, then the second hidden: one series draws, so its labels show.
	// The headroom must count that one visible series, not the two in `series`.
	const data = [
		{ m: 'Jan', r: 40, s: 1 },
		{ m: 'Feb', r: 100, s: 2 },
		{ m: 'Mar', r: 65, s: 3 },
	]

	const peakLabelAbovePeak = vi.defineHelper((container: HTMLElement) => {
		fireEvent.click(allBySlot(container, 'chart-legend-item')[1] as HTMLElement)

		const label = allBySlot(container, 'chart-value-label').find((n) => n.textContent === '100')

		const peak = allBySlot(container, 'chart-point')[1]

		expect(Number(label?.getAttribute('y'))).toBeLessThan(Number(peak?.getAttribute('cy')))
	})

	const props = {
		'aria-label': 'Revenue',
		width: 400,
		points: true,
		labels: { extremes: true },
		data,
	}

	const series = [
		{ xKey: 'm', yKey: 'r', yName: 'Revenue' },
		{ xKey: 'm', yKey: 's', yName: 'Spend' },
	] as const

	it.for<[string, () => ReactElement]>([
		['reserves the room on a LineChart', () => <LineChart {...props} series={[...series]} />],
		['reserves the room on an AreaChart', () => <AreaChart {...props} series={[...series]} />],
		[
			'reserves the room on a ComboChart, counting only its line and area series',
			() => (
				<ComboChart
					{...props}
					series={series.map((line) => ({ type: 'line' as const, ...line }))}
				/>
			),
		],
	])('%s', ([, chart]) => {
		const { container } = renderUI(chart())

		peakLabelAbovePeak(container)
	})
})
