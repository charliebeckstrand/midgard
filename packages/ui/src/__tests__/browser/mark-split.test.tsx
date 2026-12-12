import type { CSSProperties } from 'react'
import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { cn } from '../../core/cn'
import { ROOT_FOCUS_AURORA_CLASS } from '../../core/focus/root'
import type { MarkSplit } from '../../primitives/mark/mark-split'
import { splitInk } from '../../primitives/mark/mark-split'
import type { Box, MarkCorners } from '../../primitives/mark/mark-springs'
import { UIProvider } from '../../providers/ui'
import { focus } from '../../recipes/kiso/sen/focus'
import { renderUI, screen } from '../helpers'
import { nextPaint } from '../helpers/frames'
import { screenshotPixels } from './helpers/screenshot-pixels'

/** The ink of a label at rest, and its ink on the mark. */
const REST = 'rgb(113, 113, 122)'

const ON_MARK = 'rgb(9, 9, 11)'

/** The id of the mark scope of {@link Row}. */
const SCOPE = 'row'

/** No corners: the edge of the mark is a straight line through the glyphs. */
const SQUARE: MarkCorners = [0, 0, 0, 0]

/** The class of each label of {@link Row}: its ink at rest, and on the mark with `data-marked`. */
const INK = 'split-ink'

/** The style of each label of {@link Row}. */
const LABEL: CSSProperties = {
	position: 'relative',
	zIndex: 1,
	display: 'inline-block',
	font: '500 32px/40px sans-serif',
}

/**
 * Two items of a row: the first holds the mark, and each holds a label of the
 * scope. The label of the first item is current. The second label has an `id` and a child with an `id`. A third label
 * is of another scope.
 */
function Row({ far = false }: { far?: boolean }) {
	return (
		<div style={{ display: 'flex', gap: far ? 600 : 0, background: 'white' }}>
			<style>{`.${INK} { color: ${REST} } .${INK}[data-marked] { color: ${ON_MARK} }`}</style>
			<span data-testid="first" style={{ position: 'relative', padding: 8 }}>
				<span data-testid="mark" style={{ position: 'absolute', inset: 0 }} />
				<span
					data-mark-ink={SCOPE}
					data-marked=""
					data-testid="first-label"
					className={INK}
					style={LABEL}
				>
					MMM
				</span>
			</span>
			<span data-testid="second" style={{ position: 'relative', padding: 8 }}>
				<span
					data-mark-ink={SCOPE}
					data-testid="second-label"
					id="second-label"
					className={INK}
					style={LABEL}
				>
					<span id="second-text">WWW</span>
				</span>
			</span>
			<span style={{ position: 'relative', padding: 8 }}>
				<span data-mark-ink="other" data-testid="other-label" className={INK} style={LABEL}>
					OOO
				</span>
			</span>
		</div>
	)
}

/** The box of `element` on the screen. */
function measureBox(element: Element): Box {
	const { left, top, width, height } = element.getBoundingClientRect()

	return { left, top, width, height }
}

/** `split`, which a case expects to start. */
function started(split: MarkSplit | undefined): MarkSplit {
	if (split === undefined) throw new Error('expected a split')

	return split
}

/** Starts a split for a travel of the mark in the first item. */
function startSplit(): MarkSplit {
	const box = measureBox(screen.getByTestId('first'))

	return started(splitInk(screen.getByTestId('mark'), SCOPE, box, box))
}

/** The copies that a split put in the document. */
function copies(): HTMLElement[] {
	return Array.from(document.querySelectorAll<HTMLElement>('[data-slot="mark-ink"]'))
}

/**
 * Real-browser check of the split of the ink of a label at the edge of a mark
 * that travels (`primitives/mark/mark-split.ts`). The claim is a painted
 * color, so the pixel case reads a screenshot. jsdom paints nothing.
 * `motion/segment-ink-split.test.tsx` holds the split in a real travel.
 */
describe('the split of the ink of a label (real browser)', () => {
	// At this size the frame of the tester is not scaled, so one pixel of the
	// screenshot is one px of the page.
	beforeAll(() => page.viewport(414, 640))

	it('changes the ink of a glyph at the edge of the mark, to the pixel', async () => {
		renderUI(<Row />)

		const label = screen.getByTestId('first-label')

		const box = label.getBoundingClientRect()

		label.removeAttribute('data-marked')

		await nextPaint()

		const rest = await screenshotPixels(label)

		label.setAttribute('data-marked', '')

		await nextPaint()

		const onMark = await screenshotPixels(label)

		// The edge of the mark is at the middle of the label: in the middle M.
		const edge = Math.round(box.width / 2)

		const split = startSplit()

		split.paint({
			box: { left: box.left - 8, top: box.top - 8, width: edge + 8, height: box.height + 16 },
			corners: SQUARE,
		})

		await nextPaint()

		const painted = await screenshotPixels(label)

		split.rest()

		/** The most that a column of `a` and `b` differ, in one channel. */
		const columnDiff = (a: ImageData, b: ImageData, x: number) => {
			let most = 0

			for (let y = 0; y < a.height; y++) {
				for (let channel = 0; channel < 3; channel++) {
					const index = (y * a.width + x) * 4 + channel

					most = Math.max(most, Math.abs((a.data[index] ?? 0) - (b.data[index] ?? 0)))
				}
			}

			return most
		}

		// The edge cuts a glyph: the two inks differ on each side of it.
		expect(columnDiff(rest, onMark, edge - 2)).toBeGreaterThan(40)

		expect(columnDiff(rest, onMark, edge + 1)).toBeGreaterThan(40)

		// Inside the mark, each column is the label in the ink of the mark, and
		// outside it, the label in its own ink. The edge is on a whole px, so no
		// column mixes the two.
		for (let x = 0; x < painted.width; x++) {
			const reference = x < edge ? onMark : rest

			expect(columnDiff(painted, reference, x), `column ${x}`).toBe(0)
		}
	})

	it('copies each label of the scope as inert nodes with no id, and removes them at rest', () => {
		renderUI(<Row />)

		const second = screen.getByTestId('second-label')

		const split = startSplit()

		// Two copies of each label of the scope, and none of the label of the other scope.
		expect(copies()).toHaveLength(4)

		for (const copy of copies()) {
			expect(copy.inert).toBe(true)

			expect(copy).toHaveAttribute('aria-hidden', 'true')

			expect(copy).not.toHaveAttribute('data-mark-ink')

			expect(copy.querySelector('[id]')).toBeNull()

			expect(copy.id).toBe('')
		}

		expect(document.querySelectorAll('#second-text')).toHaveLength(1)

		expect(second.style.opacity).toBe('0')

		split.paint({ box: measureBox(screen.getByTestId('first')), corners: [4, 4, 4, 4] })

		const rest = second.nextElementSibling as HTMLElement

		const mark = rest.nextElementSibling as HTMLElement

		// The ink of each copy is the ink of the label with or with no `data-marked`.
		expect(rest).not.toHaveAttribute('data-marked')

		expect(rest.style.clipPath).toContain('evenodd')

		expect(mark).toHaveAttribute('data-marked', '')

		expect(getComputedStyle(rest).color).toBe(REST)

		expect(getComputedStyle(mark).color).toBe(ON_MARK)

		split.rest()

		expect(copies()).toEqual([])

		expect(second.getAttribute('style')).not.toContain('opacity')
	})

	it('leaves each press to the label under the mark', () => {
		renderUI(<Row />)

		const label = screen.getByTestId('first-label')

		const split = startSplit()

		split.paint({ box: measureBox(screen.getByTestId('first')), corners: SQUARE })

		const { left, top, width, height } = label.getBoundingClientRect()

		expect(document.elementFromPoint(left + width / 2, top + height / 2)).toBe(label)

		split.rest()
	})

	it('gives the copies the opacity of the label, and gives it back at rest', () => {
		renderUI(
			<div style={{ position: 'relative' }}>
				<span data-testid="mark" style={{ position: 'absolute', inset: 0 }} />
				<span data-mark-ink={SCOPE} data-testid="label" style={{ opacity: 0.6 }}>
					Reports
				</span>
			</div>,
		)

		const label = screen.getByTestId('label')

		const box = measureBox(label)

		const split = started(splitInk(screen.getByTestId('mark'), SCOPE, box, box))

		for (const copy of copies()) expect(copy.style.opacity).toBe('0.6')

		split.rest()

		expect(label.style.opacity).toBe('0.6')
	})

	it('takes an opacity that React writes on the label during the split', async () => {
		function Label({ opacity }: { opacity: number }) {
			return (
				<div style={{ position: 'relative' }}>
					<span data-testid="mark" style={{ position: 'absolute', inset: 0 }} />
					<span data-mark-ink={SCOPE} data-testid="label" style={{ opacity }}>
						Reports
					</span>
				</div>
			)
		}

		const { rerender } = renderUI(<Label opacity={0.6} />)

		const label = screen.getByTestId('label')

		const box = measureBox(label)

		const split = started(splitInk(screen.getByTestId('mark'), SCOPE, box, box))

		rerender(<Label opacity={1} />)

		// The observer of the split runs in a microtask after the commit.
		await Promise.resolve()

		// The label hides again, and the copies take the new opacity.
		expect(label.style.opacity).toBe('0')

		for (const copy of copies()) expect(copy.style.opacity).toBe('1')

		split.rest()

		expect(label.style.opacity).toBe('1')
	})

	it('moves the focus ring to the copy of the label that takes the focus', async () => {
		renderUI(
			<div style={{ display: 'flex' }}>
				<span style={{ position: 'relative' }}>
					<span data-testid="mark" style={{ position: 'absolute', inset: 0 }} />
					<button type="button" data-mark-ink={SCOPE}>
						List
					</button>
				</span>
				<span style={{ position: 'relative' }}>
					<button type="button" data-mark-ink={SCOPE}>
						Board
					</button>
				</span>
			</div>,
		)

		const [list, board] = screen.getAllByRole('button')

		const box = measureBox(screen.getByTestId('mark'))

		const split = started(splitInk(screen.getByTestId('mark'), SCOPE, box, box))

		/** The copy of the ink at rest of `label`, which draws its focus ring. */
		const ring = (label: HTMLElement | undefined) =>
			(label?.nextElementSibling as HTMLElement | null)?.style.outlineStyle

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(list)

		expect(ring(list)).not.toBe('')

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(board)

		expect(ring(list)).toBe('')

		expect(ring(board)).not.toBe('')

		split.rest()
	})

	it('turns the hue of the ring of a copy with the ring of its label, under the aurora setting', async ({
		onTestFinished,
	}) => {
		document.documentElement.classList.add(ROOT_FOCUS_AURORA_CLASS)

		onTestFinished(() => document.documentElement.classList.remove(ROOT_FOCUS_AURORA_CLASS))

		// The root provider puts the turn of each ring in the phase of the document.
		renderUI(
			<UIProvider>
				<span style={{ position: 'relative', display: 'inline-block', padding: 8 }}>
					<span data-testid="mark" style={{ position: 'absolute', inset: 0 }} />
					<button type="button" data-mark-ink={SCOPE} className={cn(focus.ring)}>
						List
					</button>
				</span>
			</UIProvider>,
		)

		await userEvent.keyboard('{Tab}')

		const list = screen.getByRole('button', { name: 'List' })

		expect(list).toHaveFocus()

		const box = measureBox(screen.getByTestId('mark'))

		const split = started(splitInk(screen.getByTestId('mark'), SCOPE, box, box))

		onTestFinished(() => split.rest())

		const copy = list.nextElementSibling as HTMLElement

		const start = getComputedStyle(list).outlineColor

		// The hue of the label turns. A copy with a still color keeps the color
		// of the start, so its ring would change its hue at rest.
		await expect.poll(() => getComputedStyle(list).outlineColor).not.toBe(start)

		expect(getComputedStyle(copy).outlineColor).toBe(getComputedStyle(list).outlineColor)
	})

	it('starts the turn of the hue of each new copy in the phase of the document', async ({
		onTestFinished,
	}) => {
		document.documentElement.classList.add(ROOT_FOCUS_AURORA_CLASS)

		onTestFinished(() => document.documentElement.classList.remove(ROOT_FOCUS_AURORA_CLASS))

		// No root provider, so no listener puts a turn in phase a frame later.
		renderUI(
			<div style={{ display: 'flex' }}>
				<span style={{ position: 'relative' }}>
					<span data-testid="mark" style={{ position: 'absolute', inset: 0 }} />
					<button type="button" data-mark-ink={SCOPE} className={cn(focus.ring)}>
						List
					</button>
				</span>
				<span style={{ position: 'relative' }}>
					<button type="button" data-mark-ink={SCOPE} className={cn(focus.ring)}>
						Board
					</button>
				</span>
			</div>,
		)

		const [list, board] = screen.getAllByRole('button')

		/** The start of the turn of the hue on the copy of the ink at rest of `label`. */
		const phase = (label: HTMLElement | undefined) =>
			(label?.nextElementSibling as HTMLElement | null)
				?.getAnimations()
				.find(
					(animation) => 'animationName' in animation && animation.animationName === 'focus-hue',
				)?.startTime

		await userEvent.keyboard('{Tab}')

		expect(document.activeElement).toBe(list)

		const box = measureBox(screen.getByTestId('mark'))

		const split = started(splitInk(screen.getByTestId('mark'), SCOPE, box, box))

		onTestFinished(() => split.rest())

		// In the frame of the split, before the browser starts the turn.
		expect(phase(list)).toBe(0)

		// A focus that moves during the split copies the label again.
		board?.focus({ focusVisible: true } as FocusOptions)

		expect(phase(board)).toBe(0)
	})

	it('copies no label outside the reach of the travel', () => {
		renderUI(<Row far />)

		const split = startSplit()

		expect(copies()).toHaveLength(2)

		expect(screen.getByTestId('second-label').style.opacity).toBe('')

		split.rest()
	})

	it('copies a label again when React changes it during the split', async () => {
		function Labels({ text }: { text: string }) {
			return (
				<div style={{ position: 'relative' }}>
					<span data-testid="mark" style={{ position: 'absolute', inset: 0 }} />
					<span data-mark-ink={SCOPE} data-testid="label" style={{ position: 'relative' }}>
						{text}
					</span>
				</div>
			)
		}

		const { rerender } = renderUI(<Labels text="Reports" />)

		const marker = screen.getByTestId('mark')

		const box = measureBox(screen.getByTestId('label'))

		const split = started(splitInk(marker, SCOPE, box, box))

		split.paint({ box, corners: SQUARE })

		rerender(<Labels text="Reports (3)" />)

		// The observer of the split runs in a microtask after the commit.
		await Promise.resolve()

		expect(copies().map((copy) => copy.textContent)).toEqual(['Reports (3)', 'Reports (3)'])

		// The new copies take the clip of the last frame.
		for (const copy of copies()) expect(copy.style.clipPath).toContain('path(')

		split.rest()

		expect(copies()).toEqual([])

		expect(screen.getByTestId('label')).toHaveTextContent('Reports (3)')
	})

	it('removes the copies of a label that React removes during the split', async () => {
		function Labels({ shown }: { shown: boolean }) {
			return (
				<div style={{ position: 'relative' }}>
					<span data-testid="mark" style={{ position: 'absolute', inset: 0 }} />
					<span data-mark-ink={SCOPE} style={{ position: 'relative' }}>
						1
					</span>
					{shown && (
						<span data-mark-ink={SCOPE} data-testid="glyph" style={{ position: 'relative' }}>
							2
						</span>
					)}
				</div>
			)
		}

		const { rerender } = renderUI(<Labels shown />)

		const box = measureBox(screen.getByTestId('glyph'))

		const split = started(splitInk(screen.getByTestId('mark'), SCOPE, box, box))

		expect(copies()).toHaveLength(4)

		rerender(<Labels shown={false} />)

		// The observer of the split runs in a microtask after the commit.
		await Promise.resolve()

		expect(copies().map((copy) => copy.textContent)).toEqual(['1', '1'])

		split.rest()

		expect(copies()).toEqual([])
	})
})
