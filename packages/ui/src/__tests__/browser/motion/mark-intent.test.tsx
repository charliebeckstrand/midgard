import { animate } from 'motion'
import { AnimatePresence, motion } from 'motion/react'
import { Activity, useState } from 'react'
import { describe, expect, it } from 'vitest'
import {
	Pagination,
	PaginationList,
	PaginationNext,
	PaginationPage,
} from '../../../components/pagination'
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
 * Real-Motion checks of the one rule of a `Mark`: it moves only when a press
 * or a key of the reader in its group changes the active item. Each other move
 * of the page carries it with its item, and a change that the page makes
 * paints it at its new item at once.
 */
describe('Mark moves only when the reader changes the active item (real Motion)', () => {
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

	it('travels on a press of a control of its host outside the items', async () => {
		// Next is outside the list of pages, but it is a control of the
		// Pagination, which gives its root `data-mark-group`.
		function Pages() {
			const [page, setPage] = useState(1)

			return (
				<Pagination>
					<PaginationList>
						{[1, 2, 3].map((item) => (
							<PaginationPage key={item} current={item === page} onClick={() => setPage(item)}>
								{item}
							</PaginationPage>
						))}
					</PaginationList>
					<PaginationNext onClick={() => setPage(page + 1)} />
				</Pagination>
			)
		}

		renderUI(<Pages />)

		await nextPaint()

		const transforms: string[] = []

		await sampleMotionFrames(
			() => {
				const mark = document.querySelector<HTMLElement>('[data-slot="mark"]')

				transforms.push(mark?.style.transform ?? '')

				return transforms
			},
			(read) => read.some((transform) => transform !== '') && read.at(-1) === '',
			{ during: async () => screen.getByRole('button', { name: /next/i }).click() },
		)

		expect(transforms.filter((transform) => transform !== '').length).toBeGreaterThan(1)
	})

	it('travels on a click that a phone moved onto an item from a press beside the group', async () => {
		// A tap just outside a Segment presses the frame around it. A phone
		// sends the click of the tap to the nearest item, so the reader picked
		// that item.
		renderUI(
			<div data-testid="frame" className="p-4">
				<Segment defaultValue="a">
					<SegmentControl aria-label="View">
						<SegmentItem value="a">A</SegmentItem>
						<SegmentItem value="b">B</SegmentItem>
					</SegmentControl>
				</Segment>
			</div>,
		)

		await nextPaint()

		const frame = screen.getByTestId('frame')

		const transforms: string[] = []

		await sampleMotionFrames(
			() => {
				const mark = document.querySelector<HTMLElement>('[data-slot="mark"]')

				transforms.push(mark?.style.transform ?? '')

				return transforms
			},
			(read) => read.length >= 30 || (read.some((value) => value !== '') && read.at(-1) === ''),
			{
				during: async () => {
					frame.dispatchEvent(
						new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }),
					)

					frame.dispatchEvent(
						new PointerEvent('pointerup', { bubbles: true, pointerType: 'touch' }),
					)

					screen
						.getByRole('radio', { name: 'B' })
						.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
				},
			},
		)

		expect(transforms.filter((transform) => transform !== '').length).toBeGreaterThan(1)
	})

	it('travels again on each change while a press across the items is down', async () => {
		// A drag across the items, such as the scrub of a Lightbox row, is one
		// press that changes the item many times.
		function Held({ current }: { current: 'a' | 'b' }) {
			return (
				<div>
					<Items current={current} />
				</div>
			)
		}

		const { rerender } = renderUI(<Held current="a" />)

		await nextPaint()

		screen
			.getByTestId('a')
			.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'mouse' }))

		/** The transforms of the mark of `id` while `change` moves it there. */
		async function travel(id: 'a' | 'b', change: () => void): Promise<string[]> {
			const transforms: string[] = []

			await sampleMotionFrames(
				() => {
					transforms.push(readMark(screen.getByTestId(id))?.transform ?? '')

					return transforms
				},
				(read) => read.length >= 30 || (read.some((value) => value !== '') && read.at(-1) === ''),
				{ during: async () => change() },
			)

			return transforms.filter((value) => value !== '')
		}

		expect((await travel('b', () => rerender(<Held current="b" />))).length).toBeGreaterThan(1)

		expect((await travel('a', () => rerender(<Held current="a" />))).length).toBeGreaterThan(1)

		screen
			.getByTestId('a')
			.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerType: 'mouse' }))

		// The press is up and moved the mark, so a later change paints at once.
		expect(await travel('b', () => rerender(<Held current="b" />))).toEqual([])
	})

	it('travels on the first press of an arrow key, and paints at once on each repeat', async () => {
		// Automatic activation selects the item that each arrow key focuses, so
		// a held key changes the item faster than a travel ends.
		const ITEMS = ['one', 'two', 'three', 'four']

		function Held() {
			const [value, setValue] = useState('one')

			return (
				<Segment value={value} onValueChange={(next) => next !== null && setValue(next)}>
					<SegmentControl aria-label="Count">
						{ITEMS.map((item) => (
							<SegmentItem key={item} value={item}>
								{item}
							</SegmentItem>
						))}
					</SegmentControl>
				</Segment>
			)
		}

		renderUI(<Held />)

		await nextPaint()

		/** Presses the right arrow on the focused item, and reads the transform of the mark at `item`. */
		async function press(item: string, repeat: boolean): Promise<string[]> {
			const transforms: string[] = []

			await sampleMotionFrames(
				() => {
					// The mark is a sibling of the item, in the box around it.
					const mark = screen
						.getByRole('radio', { name: item })
						.parentElement?.querySelector<HTMLElement>('[data-slot="mark"]')

					transforms.push(mark?.style.transform ?? '')

					return transforms
				},
				(read) => read.length >= 10,
				{
					during: async () => {
						document.activeElement?.dispatchEvent(
							new KeyboardEvent('keydown', { bubbles: true, key: 'ArrowRight', repeat }),
						)
					},
				},
			)

			return transforms.filter((value) => value !== '')
		}

		screen.getByRole('radio', { name: 'one' }).focus()

		expect((await press('two', false)).length).toBeGreaterThan(1)

		expect(await press('three', true)).toEqual([])

		expect(await press('four', true)).toEqual([])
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
