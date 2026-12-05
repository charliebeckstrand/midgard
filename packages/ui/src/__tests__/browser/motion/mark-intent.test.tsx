import { animate } from 'motion'
import { AnimatePresence, motion } from 'motion/react'
import { Activity, useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Segment, SegmentControl, SegmentItem } from '../../../components/segment'
import { Mark, MarkScope } from '../../../primitives/mark'
import { renderUI, screen, within } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** One frame: the offset of the mark from its item, and the inline transform of the mark. */
type Sample = { x: number; y: number; transform: string }

/** The mark in `item` against the box of `item`, or `null` while no mark shows there. */
function readMark(item: HTMLElement): Sample | null {
	const mark = item.querySelector<HTMLElement>('[data-slot="mark"]')

	if (mark === null || !mark.isConnected) return null

	const box = item.getBoundingClientRect()

	const painted = mark.getBoundingClientRect()

	return { x: painted.left - box.left, y: painted.top - box.top, transform: mark.style.transform }
}

/** Asserts that the mark rests on its item in each frame: no transform, and no offset. */
function expectStill(samples: Sample[]) {
	expect(samples.length).toBeGreaterThan(0)

	for (const { x, y, transform } of samples) {
		expect(transform).toBe('')

		expect(x).toBeCloseTo(0, 0)

		expect(y).toBeCloseTo(0, 0)
	}
}

/** Two items of a group, A over B, with the mark on the current one. */
function Items({ current }: { current: 'a' | 'b' }) {
	return (
		<MarkScope>
			{(['a', 'b'] as const).map((id) => (
				<span key={id} data-testid={id} className="relative block h-10 w-40">
					{current === id && <Mark />}
					{id}
				</span>
			))}
		</MarkScope>
	)
}

/**
 * Real-Motion checks of the one rule of a `Mark`: it moves only when the
 * active item changes. Each other move of the page carries it with its item.
 */
describe('Mark moves only when the active item changes (real Motion)', () => {
	it('stays on its item while the panel around it slides', async () => {
		renderUI(
			<div data-testid="panel">
				<Items current="a" />
			</div>,
		)

		await nextPaint()

		const item = screen.getByTestId('a')

		const samples: Sample[] = []

		let done = false

		await sampleMotionFrames(
			() => {
				const sample = readMark(item)

				if (sample !== null) samples.push(sample)

				return done
			},
			(value) => value,
			{
				during: async () => {
					await animate(
						screen.getByTestId('panel'),
						{ transform: ['translateX(0px)', 'translateX(300px)'] },
						{ duration: 0.2 },
					)

					done = true
				},
			},
		)

		expectStill(samples)
	})

	it('stays on its item while the item resizes', async () => {
		const { rerender } = renderUI(
			<div className="w-40">
				<Items current="a" />
			</div>,
		)

		await nextPaint()

		const item = screen.getByTestId('a')

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const sample = readMark(item)

				if (sample !== null) samples.push(sample)

				return samples
			},
			(read) => read.length >= 10,
			{
				during: async () =>
					rerender(
						<div className="w-80">
							<Items current="a" />
						</div>,
					),
			},
		)

		expectStill(samples)
	})

	it('travels only between the items when a layout shift moves them in the same commit', async () => {
		function Shifting() {
			const [current, setCurrent] = useState<'a' | 'b'>('a')

			return (
				<div>
					<button type="button" onClick={() => setCurrent('b')}>
						Pick B
					</button>
					{/* The pick also grows a box above the group, as a banner that shows. */}
					<div style={{ height: current === 'b' ? 200 : 0 }} />
					<Items current={current} />
				</div>
			)
		}

		renderUI(<Shifting />)

		await nextPaint()

		const b = screen.getByTestId('b')

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const sample = readMark(b)

				if (sample !== null) samples.push(sample)

				return samples
			},
			(read) => read.some(({ transform }) => transform !== '') && read.at(-1)?.transform === '',
			{ during: async () => screen.getByRole('button', { name: 'Pick B' }).click() },
		)

		const pitch =
			b.getBoundingClientRect().top - screen.getByTestId('a').getBoundingClientRect().top

		// The travel starts at A where A is after the shift, one item above B, and
		// not where A was before the shift, 200 px higher. The first frame that
		// the sampler reads can come after a tick of the springs, so the check
		// takes the bounds of each frame and the far end of the travel.
		expect(Math.min(...samples.map(({ y }) => y))).toBeLessThan(-pitch / 2)

		for (const { x, y } of samples) {
			expect(x).toBeCloseTo(0, 0)

			expect(y).toBeGreaterThanOrEqual(-pitch - 1)

			expect(y).toBeLessThanOrEqual(1)
		}
	})

	it('stays on its item while an exit moves the panel', async () => {
		function Panel() {
			const [open, setOpen] = useState(true)

			return (
				<div>
					<button type="button" onClick={() => setOpen(false)}>
						Close
					</button>
					<div style={{ height: open ? 0 : 200 }} />
					<AnimatePresence>
						{open && (
							<motion.div exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
								<Items current="a" />
							</motion.div>
						)}
					</AnimatePresence>
				</div>
			)
		}

		renderUI(<Panel />)

		await nextPaint()

		const item = screen.getByTestId('a')

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const sample = readMark(item)

				if (sample !== null) samples.push(sample)

				return item.isConnected
			},
			(connected) => !connected,
			{ during: async () => screen.getByRole('button', { name: 'Close' }).click() },
		)

		expectStill(samples)
	})

	it('paints at its item at once when a hidden Activity shows it again', async () => {
		const VIEWS = ['senate', 'governor']

		function Views() {
			const [shown, setShown] = useState('governor')

			return VIEWS.map((view) => (
				<Activity key={view} mode={view === shown ? 'visible' : 'hidden'}>
					<section aria-label={view}>
						<Segment value={view} onValueChange={(next) => next !== null && setShown(next)}>
							<SegmentControl aria-label="Office">
								{VIEWS.map((item) => (
									<SegmentItem key={item} value={item}>
										{item}
									</SegmentItem>
								))}
							</SegmentControl>
						</Segment>
						<div style={{ height: 600 }} />
					</section>
				</Activity>
			))
		}

		const pick = (from: string, item: string) =>
			within(screen.getByRole('region', { name: from }))
				.getByRole('radio', { name: item })
				.click()

		renderUI(<Views />)

		await nextPaint()

		// Hides the governor view, then shows it again.
		pick('governor', 'senate')

		await nextPaint()

		const transforms: string[] = []

		await sampleMotionFrames(
			() => {
				const mark = screen
					.getByRole('region', { name: 'governor', hidden: true })
					.querySelector<HTMLElement>('[data-slot="mark"]')

				transforms.push(mark?.style.transform ?? '')

				return transforms
			},
			(read) => read.length >= 10,
			{ during: async () => pick('senate', 'governor') },
		)

		expect(transforms.filter((value) => value !== '')).toEqual([])
	})
	it('paints at the new item at once when a press outside the group changes it', async () => {
		// A search or a link moves the current page. The reader did not act on
		// the group, so the mark does not travel.
		function Paged() {
			const [current, setCurrent] = useState<'a' | 'b'>('a')

			return (
				<>
					<button type="button" onClick={() => setCurrent('b')}>
						Go to b
					</button>
					<div>
						<Items current={current} />
					</div>
				</>
			)
		}

		renderUI(<Paged />)

		await nextPaint()

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				const sample = readMark(screen.getByTestId('b'))

				if (sample !== null) samples.push(sample)

				return samples
			},
			(read) => read.length >= 10,
			{ during: async () => screen.getByRole('button', { name: 'Go to b' }).click() },
		)

		expectStill(samples)
	})

	it('travels one time on a press in the group, and not again on a later change', async () => {
		// The owner of the value moves the current item; a press only reaches the item.
		function Pressed({ current }: { current: 'a' | 'b' }) {
			return (
				<MarkScope>
					{(['a', 'b'] as const).map((id) => (
						<button key={id} type="button" data-testid={id} className="relative block h-10 w-40">
							{current === id && <Mark />}
							{id}
						</button>
					))}
				</MarkScope>
			)
		}

		const { rerender } = renderUI(<Pressed current="a" />)

		await nextPaint()

		const press: string[] = []

		await sampleMotionFrames(
			() => {
				press.push(readMark(screen.getByTestId('b'))?.transform ?? '')

				return press
			},
			(read) => read.some((transform) => transform !== '') && read.at(-1) === '',
			{
				during: async () => {
					screen.getByTestId('b').click()

					rerender(<Pressed current="b" />)
				},
			},
		)

		// A step of the history moves the current item back with no new input.
		const later: Sample[] = []

		await sampleMotionFrames(
			() => {
				const sample = readMark(screen.getByTestId('a'))

				if (sample !== null) later.push(sample)

				return later
			},
			(read) => read.length >= 10,
			{ during: async () => rerender(<Pressed current="a" />) },
		)

		expectStill(later)
	})

	it('does not travel from a mark that stays in the document', async () => {
		// A change of the axis attaches the ref of each mark of the scope again.
		// The two marks detach and attach in one commit, but neither left, so
		// neither travels from the other.
		function Marks({ orientation }: { orientation: 'horizontal' | 'vertical' }) {
			return (
				<MarkScope orientation={orientation}>
					{(['a', 'b'] as const).map((id) => (
						<span key={id} data-testid={id} className="relative block h-10 w-40">
							<Mark />
							{id}
						</span>
					))}
				</MarkScope>
			)
		}

		const { rerender } = renderUI(<Marks orientation="horizontal" />)

		await nextPaint()

		const samples: Sample[] = []

		await sampleMotionFrames(
			() => {
				for (const id of ['a', 'b']) {
					const sample = readMark(screen.getByTestId(id))

					if (sample !== null) samples.push(sample)
				}

				return samples
			},
			(read) => read.length >= 20,
			{ during: async () => rerender(<Marks orientation="vertical" />) },
		)

		expectStill(samples)
	})
})
