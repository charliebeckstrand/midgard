import type { ComponentProps } from 'react'
import { describe, expect, it } from 'vitest'
import { MARK_GAP } from '../../../modules/chart/engine/chart-constants'
import {
	majorityMark,
	seatExtent,
	seatFit,
	seatLayout,
	seatPointStyle,
	seatRows,
} from '../../../modules/chart/engine/chart-geometry/seat'
import { SeatChart } from '../../../modules/chart/seat-chart'
import { attach, getSlot, renderUI } from '../../helpers'
import { HALF_PIXEL, LAYOUT_UNIT } from '../../helpers/geometry/tolerance'
import { hydrate, serverMarkup } from '../../helpers/hydrate'

/**
 * The server markup of a seat chart draws its seats before the width of the
 * frame is measured. The fit of a seat chart is one scale and one center, so an
 * SVG that scales its drawing to the box puts each seat where the measured
 * frame puts it. CSS places the majority label and the content of the hole by
 * the same fit, and a container query shows the label where it has the space.
 * These tests hold each group of seats, the majority line, the label, and the
 * content at the same box before and after the hydration.
 */
const GROUPS = [
	{ seats: 214, color: 'blue', label: 'Democrats' },
	{ seats: 18, color: 'zinc', label: 'Not called', hollow: true },
	{ seats: 203, color: 'red', label: 'Republicans' },
] satisfies ComponentProps<typeof SeatChart>['groups']

const cases = [
	{ name: 'a narrow box with a majority line', width: 320, props: { majority: 218 } },
	{ name: 'a wide box with no majority line', width: 640, props: {} },
	{
		name: 'a fixed height that limits the scale',
		width: 600,
		props: { majority: 218, height: 160 },
	},
	{
		name: 'a majority label',
		width: 640,
		props: { majority: { seats: 218, label: true } },
	},
	{
		name: 'a majority label with no space',
		width: 80,
		props: { majority: { seats: 218, label: true }, legend: false },
	},
	{
		name: 'a majority label at a fixed height',
		width: 600,
		props: { majority: { seats: 218, label: true }, height: 160 },
	},
	{ name: 'content in the hole', width: 320, props: { children: <span>435</span> } },
	{
		name: 'content in the hole under a label',
		width: 480,
		props: { majority: { seats: 218, label: true }, children: <span>435</span> },
	},
] as const

/** The slots of the marks, the label, and the content of the hole. */
const SLOTS = [
	'chart-seat-group',
	'chart-majority',
	'chart-majority-label',
	'chart-center',
] as const

/** The box of each mark, label, and hole content that shows. */
function boxes(container: Element) {
	return [...container.querySelectorAll(SLOTS.map((slot) => `[data-slot="${slot}"]`).join(', '))]
		.map((node) => ({
			slot: node.getAttribute('data-slot'),
			// The content of the hole, not the layer over the whole frame.
			node: node.getAttribute('data-slot') === 'chart-center' ? node.firstElementChild : node,
		}))
		.flatMap(({ slot, node }) => {
			if (!node) return []

			const rect = node.getBoundingClientRect()

			// A label in a run of widths that does not show it takes no box.
			if (rect.width === 0 || getComputedStyle(node).opacity !== '1') return []

			return [
				{ slot, box: { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom } },
			]
		})
}

describe('seat chart before measure (real browser)', () => {
	it.each(cases)(
		'draws the seats where the measured frame draws them: $name',
		({ width, props }) => {
			const chart = (
				<div style={{ width }}>
					<SeatChart aria-label="House seats" groups={GROUPS} {...props} />
				</div>
			)

			const container = attach(serverMarkup(chart))

			const before = boxes(container)

			expect(before.filter((mark) => mark.slot === 'chart-seat-group')).toHaveLength(GROUPS.length)

			const { onRecoverableError } = hydrate(container, chart)

			expect(onRecoverableError).not.toHaveBeenCalled()

			// The measured SVG has replaced the drawing of the server markup.
			expect(container.querySelector('svg[width]')).not.toBeNull()

			const after = boxes(container)

			expect(after.map((mark) => mark.slot)).toEqual(before.map((mark) => mark.slot))

			before.forEach((mark, at) => {
				expect(after[at]?.box).toMatchBox(mark.box, { tolerance: HALF_PIXEL })
			})
		},
	)

	// The hole and the label take their place from CSS before and after the
	// measure, so the cases above cannot tell a wrong rule. The point must sit
	// where the measured fit puts it.
	it.each([
		{ width: 320, height: 160, label: false },
		{ width: 320, height: 160, label: true },
		{ width: 600, height: 160, label: true },
		{ width: 101, height: 77, label: true },
	])('places a point by the rule of the fit: $width x $height, label $label', (box) => {
		const layout = seatLayout(435, seatRows(435), 218)

		const extent = seatExtent(layout)

		const point = majorityMark(layout)?.top ?? { x: 0, y: 0 }

		const fit = seatFit(box.width, box.height, MARK_GAP, extent, box.label)

		for (const at of [{ x: 0, y: 0 }, point]) {
			const container = attach(
				serverMarkup(
					<div
						className="relative"
						style={{ width: box.width, height: box.height, containerType: 'size' }}
					>
						<div
							className="absolute size-0"
							style={seatPointStyle(at, MARK_GAP, extent, box.label)}
						/>
					</div>,
				),
			)

			const frame = container.firstElementChild?.getBoundingClientRect()

			const anchor = container.firstElementChild?.firstElementChild?.getBoundingClientRect()

			expect((anchor?.left ?? 0) - (frame?.left ?? 0)).toBeNear(
				fit.cx + at.x * fit.scale,
				LAYOUT_UNIT,
			)

			expect((anchor?.top ?? 0) - (frame?.top ?? 0)).toBeNear(
				fit.cy + at.y * fit.scale,
				LAYOUT_UNIT,
			)
		}
	})

	// The anchor of the hole reads the frame in container units, so it must sit
	// at the center of the arcs, where the measured fit puts it.
	it.each([
		{ name: 'no majority', width: 320, height: undefined, majority: undefined, label: false },
		// A tall frame bounds the scale by the width, so the top margin of the label moves the center.
		{ name: 'a label', width: 480, height: 320, majority: 218, label: true },
	])('anchors the content of the hole at the center of the arcs: $name', (chart) => {
		const { container } = renderUI(
			<div style={{ width: chart.width }}>
				<SeatChart
					aria-label="House seats"
					groups={GROUPS}
					height={chart.height}
					majority={chart.majority && { seats: chart.majority, label: chart.label }}
				>
					<span>435</span>
				</SeatChart>
			</div>,
		)

		const plot = getSlot(container, 'chart-plot')

		const frame = plot.getBoundingClientRect()

		const layout = seatLayout(435, seatRows(435), chart.majority)

		const fit = seatFit(
			plot.clientWidth,
			plot.clientHeight,
			MARK_GAP,
			seatExtent(layout),
			chart.label,
		)

		const content = getSlot(container, 'chart-center').firstElementChild?.getBoundingClientRect()

		expect(((content?.left ?? 0) + (content?.right ?? 0)) / 2 - frame.left).toBeNear(
			fit.cx,
			HALF_PIXEL,
		)

		expect((content?.bottom ?? 0) - frame.top).toBeNear(fit.cy, HALF_PIXEL)
	})

	it('paints the majority label before the measure', () => {
		const container = attach(
			serverMarkup(
				<div style={{ width: 640 }}>
					<SeatChart
						aria-label="House seats"
						groups={GROUPS}
						majority={{ seats: 218, label: true }}
					/>
				</div>,
			),
		)

		expect(boxes(container).map((mark) => mark.slot)).toContain('chart-majority-label')
	})
})
