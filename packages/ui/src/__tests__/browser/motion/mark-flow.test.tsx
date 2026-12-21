import { describe, expect, it } from 'vitest'
import { Mark, MarkScope } from '../../../primitives/mark'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { readFade } from '../helpers/mark-fade'
import { sampleMotionFrames } from '../helpers/motion-frame'

/** Two words of a text, with the mark on the current one. `wrap` puts B on a second line. */
function Words({ current, wrap = false }: { current: 'a' | 'b'; wrap?: boolean }) {
	return (
		<p className="w-80">
			<MarkScope flow>
				{(['a', 'b'] as const).map((id) => (
					<span
						key={id}
						data-testid={id}
						className={wrap ? 'relative block w-20' : 'relative me-20 inline-block w-20'}
					>
						{current === id && <Mark />}
						{id}
					</span>
				))}
			</MarkScope>
		</p>
	)
}

/** The inline transform of the mark in each frame while `during` moves it to B. */
async function transformsTo(
	during: () => void,
	item: () => HTMLElement,
): Promise<readonly string[]> {
	const transforms: string[] = []

	await sampleMotionFrames(
		() => {
			const mark = item().querySelector<HTMLElement>('[data-slot="mark"]')

			if (mark !== null) transforms.push(mark.style.transform)

			return transforms
		},
		(read) => read.length >= 12,
		{ during: async () => during() },
	)

	return transforms
}

/**
 * Real-Motion checks of a `MarkScope` with `flow`: the marks follow a flow of
 * text, such as the lit word of a read-along. A change that the page makes,
 * with no press or key of the reader, moves the mark along a line, and a move
 * to another line does not travel across the text.
 */
describe('Mark in a flow scope (real Motion)', () => {
	it('travels along a line on a change with no input of the reader', async () => {
		const { rerender } = renderUI(<Words current="a" />)

		await nextPaint()

		const transforms = await transformsTo(
			() => rerender(<Words current="b" />),
			() => screen.getByTestId('b'),
		)

		const travels = transforms.filter((transform) => transform.startsWith('translate('))

		expect(travels.length).toBeGreaterThan(0)

		// The two words have one size, and the mark does not stretch between them.
		for (const transform of travels) expect(transform).toMatch(/scale\(1(?:, 1)?\)$/)
	})

	it('dissolves, and does not travel, to a word on another line', async () => {
		const { rerender } = renderUI(<Words current="a" wrap />)

		await nextPaint()

		const transforms = await transformsTo(
			() => {
				rerender(<Words current="b" wrap />)

				// The copy of the mark that left paints its fade out at its word.
				expect(screen.getByTestId('a').querySelector('[data-slot="mark-fade"]')).not.toBeNull()

				// The new mark shows at once, so a brief word also lights.
				expect(readFade().mark?.getAnimations()).toEqual([])
			},
			() => screen.getByTestId('b'),
		)

		expect(transforms.every((transform) => transform === '')).toBe(true)
	})

	it.each([
		{
			name: 'travels to a larger word on the same line',
			row: 'items-center',
			large: 'h-12',
			fades: 0,
		},
		{
			name: 'dissolves to a taller word on another line',
			row: 'items-start',
			large: 'h-15',
			fades: 1,
		},
	])('$name', async ({ row, large, fades }) => {
		const Sized = ({ current }: { current: 'a' | 'b' }) => (
			<MarkScope flow>
				<div data-testid="row" className={`flex gap-8 ${row}`}>
					<span className="relative h-5 w-20">{current === 'a' && <Mark />}</span>
					<span className={`relative w-20 ${large}`}>{current === 'b' && <Mark />}</span>
				</div>
			</MarkScope>
		)

		const { rerender } = renderUI(<Sized current="a" />)

		await nextPaint()

		rerender(<Sized current="b" />)

		expect(screen.getByTestId('row').querySelectorAll('[data-slot="mark-fade"]')).toHaveLength(
			fades,
		)
	})
})
