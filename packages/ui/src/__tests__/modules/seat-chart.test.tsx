import { describe, expect, it } from 'vitest'
import { MARK_GAP } from '../../modules/chart/engine/chart-constants'
import { seatExtent, seatFit, seatLayout } from '../../modules/chart/engine/chart-geometry/seat'
import type { SeatChartProps } from '../../modules/chart/seat-chart'
import { SeatChart } from '../../modules/chart/seat-chart'
import { allBySlot, bySlot, fireEvent, getSlot, present, renderUI } from '../helpers'
import { CHART_RECEDE } from '../helpers/recede'

const GROUPS: SeatChartProps['groups'] = [
	{ seats: 47, color: 'blue', label: 'Democrats' },
	{ seats: 6, color: 'zinc', label: 'Not called', hollow: true },
	{ seats: 47, color: 'red', label: 'Republicans' },
]

function chart(extra?: Partial<SeatChartProps>) {
	return (
		<SeatChart
			aria-label="Senate seats"
			groups={GROUPS}
			majority={51}
			width={400}
			height={200}
			legend={false}
			{...extra}
		/>
	)
}

/** Whether each group of seats recedes behind an emphasis. */
function receded(container: HTMLElement): boolean[] {
	return allBySlot(container, 'chart-seat-group').map(
		(path) => path.parentElement?.getAttribute('class')?.includes(CHART_RECEDE) ?? false,
	)
}

/** The number of discs in a seat path, or of dashes in the majority line: each opens with one move. */
function discs(path: Element): number {
	return (path.getAttribute('d')?.match(/M/g) ?? []).length
}

describe('SeatChart', () => {
	it('draws one path per group, with a disc for each seat', () => {
		const { container } = renderUI(chart())

		const paths = allBySlot(container, 'chart-seat-group')

		expect(paths.map(discs)).toEqual([47, 6, 47])
	})

	it('strokes a hollow group as rings and fills the rest', () => {
		const { container } = renderUI(chart())

		const [democrats, open] = allBySlot(container, 'chart-seat-group')

		expect(open).toHaveAttribute('fill', 'none')

		expect(open?.getAttribute('class')).toContain('stroke-zinc')

		expect(democrats).not.toHaveAttribute('fill')

		expect(democrats?.getAttribute('class')).toContain('fill-blue')
	})

	it('paints a group in a raw color inline, as a ring or a disc', () => {
		const { container } = renderUI(
			chart({
				legend: true,
				groups: [
					{ seats: 47, color: '#1d4ed8', label: 'Democrats' },
					{ seats: 6, color: 'oklch(0.7 0 0)', label: 'Not called', hollow: true },
					{ seats: 47, color: 'red', label: 'Republicans' },
				],
			}),
		)

		const [democrats, open, republicans] = allBySlot(container, 'chart-seat-group')

		expect(democrats).toHaveAttribute('fill', '#1d4ed8')

		expect(democrats?.getAttribute('class') ?? '').not.toContain('fill-')

		expect(open).toHaveAttribute('fill', 'none')

		expect(open).toHaveAttribute('stroke', 'oklch(0.7 0 0)')

		expect(open?.getAttribute('class') ?? '').not.toContain('stroke-')

		expect(republicans?.getAttribute('class')).toContain('fill-red')

		const keys = allBySlot(container, 'chart-legend-item').map((item) =>
			item.querySelector('[data-slot="swatch"]'),
		)

		expect(keys[0]).toHaveStyle({ color: '#1d4ed8' })

		expect(keys[2]?.getAttribute('style')).toBeNull()
	})

	it('draws the majority line only with a majority inside the chamber', () => {
		expect(bySlot(renderUI(chart()).container, 'chart-majority')).not.toBeNull()

		expect(bySlot(renderUI(chart({ majority: undefined })).container, 'chart-majority')).toBeNull()

		expect(bySlot(renderUI(chart({ majority: 101 })).container, 'chart-majority')).toBeNull()
	})

	it('draws the majority line as dashes', () => {
		expect(discs(getSlot(renderUI(chart()).container, 'chart-majority'))).toBeGreaterThan(1)
	})

	it('labels the majority above its line only with majority.label', () => {
		expect(bySlot(renderUI(chart()).container, 'chart-majority-label')).toBeNull()

		const label = bySlot(
			renderUI(chart({ majority: { seats: 51, label: true } })).container,
			'chart-majority-label',
		)

		expect(label?.textContent).toBe('51 to win')

		expect(label?.getAttribute('text-anchor')).toBe('middle')

		expect(
			bySlot(
				renderUI(chart({ majority: { seats: 101, label: true } })).container,
				'chart-majority-label',
			),
		).toBeNull()
	})

	it('keeps the majority label a gap from the sides of the frame', () => {
		const label = (width: number) =>
			bySlot(
				renderUI(chart({ majority: { seats: 51, label: true }, width, height: width / 2 }))
					.container,
				'chart-majority-label',
			)

		// At 70 px the label fits the frame, but not with the gap on each side.
		expect(label(70)).toBeNull()

		expect(label(76)).not.toBeNull()
	})

	it('reserves no room for a label where the chamber has no aisle', () => {
		const seats = (majority: SeatChartProps['majority']) =>
			allBySlot(renderUI(chart({ majority })).container, 'chart-seat-group').map((path) =>
				path.getAttribute('d'),
			)

		expect(seats({ seats: 101, label: true })).toEqual(seats(101))
	})

	it('drops the majority label where it has no space, and keeps the line', () => {
		const { container } = renderUI(
			chart({ majority: { seats: 51, label: true }, width: 60, height: 30 }),
		)

		expect(bySlot(container, 'chart-majority-label')).toBeNull()

		expect(bySlot(container, 'chart-majority')).not.toBeNull()
	})

	it('names each group in a key with no switches', () => {
		const { container } = renderUI(chart({ legend: true }))

		expect(allBySlot(container, 'chart-legend-item').map((item) => item.textContent)).toEqual([
			'Democrats',
			'Not called',
			'Republicans',
		])

		// An inert entry is out of the tab order and the tree of controls.
		for (const item of allBySlot(container, 'chart-legend-item'))
			expect(item).toHaveAttribute('inert')
	})

	it('keys a hollow group with a frame and the rest with a fill', () => {
		const { container } = renderUI(chart({ legend: true }))

		const keys = allBySlot(container, 'chart-legend-item').map(
			(item) => item.querySelector('[data-slot="swatch"]')?.getAttribute('data-variant') ?? null,
		)

		expect(keys).toEqual(['solid', 'outline', 'solid'])
	})

	it('lists the seats of each group in the data table', () => {
		const { container } = renderUI(chart())

		const table = present(bySlot(container, 'chart-table'), 'the data table')

		expect(table.textContent).toContain('Seats')

		expect(table.textContent).toContain('Not called')

		expect(table.textContent).toContain('47')
	})

	it('renders its children in the hole', () => {
		const { container } = renderUI(chart({ children: <span>51 to win</span> }))

		expect(bySlot(container, 'chart-center')?.textContent).toBe('51 to win')
	})

	it('lights the group under the pointer and recedes the rest', () => {
		const { container } = renderUI(chart())

		const hit = getSlot(container, 'chart-hit')

		hit.getBoundingClientRect = () =>
			({ left: 0, top: 0, right: 400, bottom: 200, width: 400, height: 200, x: 0, y: 0 }) as DOMRect

		const layout = seatLayout(100, 5, 51)

		const fit = seatFit(400, 200, MARK_GAP, seatExtent(layout))

		// The last seat sits at the end of the hemicycle, in the last group.
		const seat = layout.seats.at(-1)

		if (!seat) throw new Error('expected the last seat')

		fireEvent.pointerMove(hit, {
			clientX: fit.cx + seat.x * fit.scale,
			clientY: fit.cy + seat.y * fit.scale,
		})

		expect(receded(container)).toEqual([true, true, false])

		fireEvent.pointerLeave(hit)

		expect(receded(container)).toEqual([false, false, false])
	})

	it('reads the seats of the pointed group at full strength', () => {
		const { container } = renderUI(chart())

		const hit = getSlot(container, 'chart-hit')

		hit.getBoundingClientRect = () =>
			({ left: 0, top: 0, right: 400, bottom: 200, width: 400, height: 200, x: 0, y: 0 }) as DOMRect

		const layout = seatLayout(100, 5, 51)

		const fit = seatFit(400, 200, MARK_GAP, seatExtent(layout))

		const seat = layout.seats.at(-1)

		if (!seat) throw new Error('expected the last seat')

		fireEvent.pointerMove(hit, {
			clientX: fit.cx + seat.x * fit.scale,
			clientY: fit.cy + seat.y * fit.scale,
		})

		const row = getSlot(document, 'chart-tooltip-row')

		expect(row.textContent).toContain('47')

		expect(row.getAttribute('class')).not.toContain(CHART_RECEDE)

		// A seat is a disc, which keeps its hue under forced colors, so its key does too.
		expect(row.querySelector('[data-slot="swatch"]')?.getAttribute('class')).toContain(
			'forced-color-adjust-none',
		)
	})

	it('draws an empty chamber with no seats and no hit layer', () => {
		const { container } = renderUI(chart({ groups: [], majority: undefined }))

		expect(allBySlot(container, 'chart-seat-group')).toHaveLength(0)

		expect(bySlot(container, 'chart-hit')).toBeNull()
	})
})
