import { beforeAll, describe, expect, it } from 'vitest'
import { page } from 'vitest/browser'
import { Stat, StatLabel, StatValue } from '../../../components/stat'
import { DonutChart } from '../../../modules/chart/donut-chart'
import { HOLE_MIN_SCALE } from '../../../modules/chart/engine/chart-hole'
import { SeatChart } from '../../../modules/chart/seat-chart'
import { allBySlot, attach, getSlot, renderUI, waitFor } from '../../helpers'
import { HALF_PIXEL, PIXEL } from '../../helpers/geometry/tolerance'
import { hydrate, serverMarkup } from '../../helpers/hydrate'
import { installDocsFont } from '../helpers/docs-font'

/**
 * The content in the hole of a chart fits the hole. A donut that is too narrow
 * for its center content scales the content down until its corners touch the
 * hole, and content that would become too small to read does not show. The
 * plot keeps the content as its description in each case.
 *
 * Rides the real browser because the claim is a computed one: jsdom has no
 * text layout.
 */
const DATA = [
	{ source: 'Search', visits: 4800 },
	{ source: 'Direct', visits: 2300 },
	{ source: 'Referral', visits: 1400 },
	{ source: 'Social', visits: 840 },
]

/** The hole radius as a fraction of the outer radius, as the donut draws it. */
const INNER_RATIO = 0.6

/** The gap between the content and the ring. */
const RING_GAP = 4

const CENTER = (
	<Stat>
		<StatLabel>Total visits</StatLabel>
		<StatValue>9,340</StatValue>
	</Stat>
)

/** A donut with center content, at `width`. */
function chart(width: number) {
	return (
		<div style={{ width }}>
			<DonutChart
				aria-label="Traffic by source"
				data={DATA}
				series={[{ xKey: 'source', yKey: 'visits' }]}
				legend={false}
			>
				{CENTER}
			</DonutChart>
		</div>
	)
}

/** Renders the donut at `width`, and gives the content box once the frame measures. */
async function donut(width: number) {
	const { container } = renderUI(chart(width))

	const content = await waitFor(() => {
		const found = getSlot(container, 'chart-center').firstElementChild

		if (!(found instanceof HTMLElement) || found.offsetWidth === 0) {
			throw new Error('expected the center content')
		}

		expect(allBySlot(container, 'chart-slice').length).toBe(DATA.length)

		return found
	})

	return { container, content }
}

/** The outer radius of the ring: half the width of the box of its slices. */
function ringRadius(container: HTMLElement): number {
	const boxes = allBySlot(container, 'chart-slice').map((slice) => slice.getBoundingClientRect())

	const left = Math.min(...boxes.map((box) => box.left))

	const right = Math.max(...boxes.map((box) => box.right))

	return (right - left) / 2
}

describe('chart hole fit (real browser)', () => {
	beforeAll(() => page.viewport(960, 700))

	installDocsFont()

	for (const width of [140, 160, 200]) {
		it(`fits the center content in the hole of a ${width}px donut`, async () => {
			const { container, content } = await donut(width)

			const box = content.getBoundingClientRect()

			const hole = ringRadius(container) * INNER_RATIO - RING_GAP

			expect(Math.hypot(box.width / 2, box.height / 2)).toBeLessThanOrEqual(hole + PIXEL)

			expect(getComputedStyle(content).opacity).toBe('1')
		})
	}

	it('paints the content in the hole before the measure, where the measured frame paints it', async () => {
		const element = chart(320)

		const container = attach(serverMarkup(element))

		expect(
			getSlot(container, 'chart-plot').querySelector('[data-slot=chart-prepaint]'),
		).not.toBeNull()

		const served = getSlot(container, 'chart-center').firstElementChild

		if (!(served instanceof HTMLElement)) throw new Error('expected the center content')

		// The content fits the hole, so the server paints it at its own size.
		expect(getComputedStyle(served).opacity).toBe('1')

		const before = served.getBoundingClientRect()

		const { onRecoverableError } = hydrate(container, element)

		expect(onRecoverableError).not.toHaveBeenCalled()

		await waitFor(() => expect(allBySlot(container, 'chart-slice').length).toBe(DATA.length))

		const content = getSlot(container, 'chart-center').firstElementChild

		if (!(content instanceof HTMLElement)) throw new Error('expected the center content')

		expect(getComputedStyle(content).opacity).toBe('1')

		expect(content.getBoundingClientRect()).toMatchBox(before, { tolerance: HALF_PIXEL })
	})

	it('holds the content of a donut with callouts until the measure places the pie', () => {
		const container = attach(
			serverMarkup(
				<div style={{ width: 512 }}>
					<DonutChart
						aria-label="Traffic by source"
						data={DATA}
						series={[{ xKey: 'source', yKey: 'visits' }]}
						labels={{ callouts: true }}
						legend={false}
					>
						{CENTER}
					</DonutChart>
				</div>,
			),
		)

		const served = getSlot(container, 'chart-center').firstElementChild

		if (!(served instanceof HTMLElement)) throw new Error('expected the center content')

		// The callouts move the center of the pie, so the content has no place yet.
		expect(getComputedStyle(served).opacity).toBe('0')
	})

	it('keeps the size of center content that fits', async () => {
		const { content } = await donut(320)

		expect(getComputedStyle(content).scale).toBe('none')
	})

	it('does not show center content that would scale below the legible floor', async () => {
		const { container, content } = await donut(100)

		expect(Number(getComputedStyle(content).scale)).toBeLessThan(HOLE_MIN_SCALE)

		expect(getComputedStyle(content).opacity).toBe('0')

		// The plot keeps the content as its description.
		expect(getSlot(container, 'chart-plot')).toHaveAccessibleDescription(/9,340/)
	})

	it('does not show the content of a seat chart hole too small to read', async () => {
		const { container } = renderUI(
			<div style={{ width: 160 }}>
				<SeatChart
					aria-label="House seats"
					groups={[
						{ label: 'Left', seats: 220, color: 'blue' },
						{ label: 'Right', seats: 215, color: 'red' },
					]}
					legend={false}
				>
					{CENTER}
				</SeatChart>
			</div>,
		)

		await waitFor(() => {
			const content = getSlot(container, 'chart-center').firstElementChild

			if (!(content instanceof HTMLElement)) throw new Error('expected the hole content')

			expect(getComputedStyle(content).opacity).toBe('0')
		})
	})
})
