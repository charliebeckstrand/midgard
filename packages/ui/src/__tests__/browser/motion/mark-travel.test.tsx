import { StrictMode } from 'react'
import { describe, expect, it } from 'vitest'
import { Segment, SegmentControl, SegmentItem } from '../../../components/segment'
import { Stepper, StepperStep, StepperTitle } from '../../../components/stepper'
import { Mark, MarkScope } from '../../../primitives/mark'
import { MarkSpeedContext } from '../../../primitives/mark/context'
import { k } from '../../../recipes/kata/mark'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'
import { budget } from '../helpers/wall-clock'

/** One frame of a travel: the painted box of the mark, its transform, its painted corner radius, and the time of the frame. */
type Sample = {
	left: number
	right: number
	width: number
	transform: string
	radius: number
	time: number
}

/** The keys of 30 rows of a column. */
const ROWS = Array.from({ length: 30 }, (_, index) => `row-${index}`)

/** A horizontal Stepper of three steps at `value`. */
function Steps({ value }: { value: number }) {
	return (
		<Stepper value={value} onValueChange={() => {}} orientation="horizontal">
			{['Cart', 'Shipping', 'Payment'].map((title, index) => (
				<StepperStep key={title} value={index}>
					<StepperTitle>{title}</StepperTitle>
				</StepperStep>
			))}
		</Stepper>
	)
}

/** The mark of `root`, or `null` while no mark shows. */
function markIn(root: ParentNode): HTMLElement | null {
	return root.querySelector<HTMLElement>('[data-slot="mark"]')
}

/**
 * The radius of the top start corner of `mark` as it paints, in px on the
 * inline axis. The travel scales the mark, and writes the radius in the space
 * of the mark before the scale.
 */
function paintedRadius(mark: HTMLElement, width: number): number {
	const value = mark.style.borderTopLeftRadius || getComputedStyle(mark).borderTopLeftRadius

	const [across = '0'] = value.split(' ')

	return Number.parseFloat(across) * (width / mark.offsetWidth)
}

/**
 * Presses `item`, and gives each frame of the mark of `root` until it rests.
 * `deadline` is the time in ms that the travel has to rest, after the press.
 */
async function sampleTravel(
	root: ParentNode,
	item: HTMLElement,
	deadline?: number,
): Promise<Sample[]> {
	// A reader presses a group that has painted.
	await nextPaint()

	const samples: Sample[] = []

	await sampleMotionFrames(
		() => {
			const mark = markIn(root)

			if (mark !== null) {
				const { left, right, width } = mark.getBoundingClientRect()

				samples.push({
					left,
					right,
					width,
					transform: mark.style.transform,
					radius: paintedRadius(mark, width),
					time: performance.now(),
				})
			}

			return samples
		},
		(read) => read.some(({ transform }) => transform !== '') && read.at(-1)?.transform === '',
		{ during: async () => item.click(), ...(deadline === undefined ? {} : { deadline }) },
	)

	return samples
}

/**
 * Real-Motion check of the travel of a `Mark` from one item to the next.
 * `reduced-motion/mark-travel.test.tsx` holds the paint with no travel for a
 * reader who asks for reduced motion.
 */
describe('Mark travel (real Motion)', () => {
	it('moves with a 2D transform in each frame, and rests with no inline style', async () => {
		renderUI(
			<Segment defaultValue="overview">
				<SegmentControl aria-label="View">
					<SegmentItem value="overview">Overview</SegmentItem>
					<SegmentItem value="county">By county</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		const samples = await sampleTravel(
			document.body,
			screen.getByRole('radio', { name: 'By county' }),
		)

		const travel = samples.filter(({ transform }) => transform !== '')

		expect(travel.length).toBeGreaterThan(1)

		// WebKit gives an element with a 3D transform a layer of its own, above the label.
		expect(travel.filter(({ transform }) => transform.includes('3d'))).toEqual([])

		const mark = markIn(document.body)

		expect(mark?.getAttribute('style') ?? '').toBe('')

		expect(mark).not.toHaveAttribute('data-traveling')
	})

	it('plays the travel at the speed of MarkSpeedContext', async () => {
		/** The time in ms from the first frame of a travel to its rest, at `speed`. */
		async function travelTime(speed: number): Promise<number> {
			const { unmount } = renderUI(
				<MarkSpeedContext value={speed}>
					<Segment defaultValue="overview">
						<SegmentControl aria-label="View">
							<SegmentItem value="overview">Overview</SegmentItem>
							<SegmentItem value="county">By county</SegmentItem>
						</SegmentControl>
					</Segment>
				</MarkSpeedContext>,
			)

			const samples = await sampleTravel(
				document.body,
				screen.getByRole('radio', { name: 'By county' }),
				// A travel at a quarter of the speed takes about 2.5 s.
				budget(5000),
			)

			unmount()

			const start = samples.find(({ transform }) => transform !== '')?.time ?? 0

			return (samples.at(-1)?.time ?? 0) - start
		}

		const normal = await travelTime(1)

		const slow = await travelTime(0.25)

		// The spring runs on the clock of the frames, so a quarter of the speed takes
		// about four times as long. A long frame under load adds to each time alike.
		expect(slow).toBeGreaterThan(2 * normal)
	})

	it('travels under StrictMode', async () => {
		// In development, StrictMode can detach and attach the ref of a new mark
		// again after its commit. The travel must still run.
		renderUI(
			<StrictMode>
				<Segment defaultValue="overview">
					<SegmentControl aria-label="View">
						<SegmentItem value="overview">Overview</SegmentItem>
						<SegmentItem value="county">By county</SegmentItem>
					</SegmentControl>
				</Segment>
			</StrictMode>,
		)

		const samples = await sampleTravel(
			document.body,
			screen.getByRole('radio', { name: 'By county' }),
		)

		expect(samples.filter(({ transform }) => transform !== '').length).toBeGreaterThan(1)
	})

	it('stretches along the travel, and arrives at the size of the new item in the same motion', async () => {
		renderUI(
			<Segment defaultValue="day">
				<SegmentControl aria-label="View">
					<SegmentItem value="day">Day</SegmentItem>
					<SegmentItem value="week">Week</SegmentItem>
					<SegmentItem value="month">Month</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		const from = screen.getByRole('radio', { name: 'Day' }).getBoundingClientRect()

		const to = screen.getByRole('radio', { name: 'Month' }).getBoundingClientRect()

		const samples = await sampleTravel(document.body, screen.getByRole('radio', { name: 'Month' }))

		const fromCenter = from.left + from.width / 2

		const toCenter = to.left + to.width / 2

		// The stretch of each frame: the width over the blend of the two widths at
		// the progress that the center gives.
		const stretches = samples.map(({ left, right, width }) => {
			const progress = ((left + right) / 2 - fromCenter) / (toCenter - fromCenter)

			return width - (from.width + (to.width - from.width) * progress)
		})

		expect(Math.max(...stretches)).toBeGreaterThan(2)

		// The mark ends on the new item.
		const rest = samples.at(-1)

		expect(rest?.left).toBeCloseTo(to.left, 0)

		expect(rest?.right).toBeCloseTo(to.right, 0)
	})

	it('keeps the corner radius of the items in each frame', async () => {
		renderUI(
			<Segment defaultValue="overview">
				<SegmentControl aria-label="View">
					<SegmentItem value="overview">Overview</SegmentItem>
					<SegmentItem value="county">By county with a long label</SegmentItem>
				</SegmentControl>
			</Segment>,
		)

		const samples = await sampleTravel(
			document.body,
			screen.getByRole('radio', { name: 'By county with a long label' }),
		)

		for (const { radius } of samples) expect(radius).toBeCloseTo(8, 0)
	})

	it('keeps a round mark round inside the short side of the box', async () => {
		const { container, rerender } = renderUI(<Steps value={0} />)

		await nextPaint()

		const samples: { radius: number; width: number; height: number }[] = []

		await sampleMotionFrames(
			() => {
				const mark = markIn(container)

				if (mark !== null && mark.style.transform !== '') {
					const { width, height } = mark.getBoundingClientRect()

					samples.push({ radius: paintedRadius(mark, width), width, height })
				}

				return mark?.style.transform ?? ''
			},
			(transform) => samples.length > 0 && transform === '',
			{
				// The reader presses the step, and the owner of the value moves it.
				during: async () => {
					screen.getByText('Payment').click()

					rerender(<Steps value={2} />)
				},
			},
		)

		expect(samples.length).toBeGreaterThan(0)

		// A full round holds at half the short side: the mark stretches into a
		// capsule.
		for (const { radius, width, height } of samples)
			expect(radius).toBeCloseTo(Math.min(width, height) / 2, 0)
	})

	it('caps the stretch of a far travel, also when a press cuts the travel short', async () => {
		/** A column of 30 rows of 40 px, with the mark on row `current`. */
		function Rows({ current }: { current: number }) {
			return (
				<MarkScope orientation="vertical">
					{ROWS.map((row, index) => (
						<span key={row} data-row={index} className="relative block h-10 w-40">
							{current === index && <Mark />}
						</span>
					))}
				</MarkScope>
			)
		}

		const { container, rerender } = renderUI(<Rows current={0} />)

		await nextPaint()

		const heights: number[] = []

		const transforms: string[] = []

		let turned = false

		/** Presses row `index`, and moves the mark there, as the owner of the value does. */
		const press = (index: number) => {
			container.querySelector<HTMLElement>(`[data-row="${index}"]`)?.click()

			rerender(<Rows current={index} />)
		}

		await sampleMotionFrames(
			() => {
				const mark = markIn(container)

				if (mark !== null) {
					heights.push(mark.getBoundingClientRect().height)

					transforms.push(mark.style.transform)
				}

				// Mid-travel, a press sends the mark back to the first row.
				if (!turned && heights.length === 8) {
					turned = true

					press(0)
				}

				return mark?.style.transform ?? ''
			},
			(transform) => turned && transform === '',
			{ deadline: budget(3000), during: async () => press(29) },
		)

		expect(transforms.filter((transform) => transform !== '').length).toBeGreaterThan(1)

		// Along the travel, the mark is at most `k.pace.stretch` times a row. The
		// second travel starts from a stretched box, and does not stretch more.
		expect(Math.max(...heights)).toBeLessThanOrEqual(40 * k.pace.stretch + 0.5)
	})
})
