import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Rating } from '../../../components/rating'
import { renderUI } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/** The box of the first element of `slot` in `container`. */
function box(container: HTMLElement, slot: string, index = 0): DOMRect {
	const element = container.querySelectorAll(`[data-slot="${slot}"]`)[index]

	if (!element) throw new Error(`no ${slot} at ${index}`)

	return element.getBoundingClientRect()
}

/** The box of the glyph of the star that holds the fill at `index`: the box the fill is measured against. */
function glyph(container: HTMLElement, index: number): DOMRect {
	const fill = container.querySelectorAll('[data-slot="rating-fill"]')[index]

	if (!fill?.parentElement) throw new Error(`no rating-fill at ${index}`)

	return fill.parentElement.getBoundingClientRect()
}

/**
 * A Rating at a half step splits each star into a start half and an end half.
 * The two halves fill the cell of the star, and they meet at the center of the
 * glyph.
 * The halves and the part fill sit on the inline axis, so a right-to-left row
 * mirrors them. Only a real browser lays out the inline axis.
 */
describe('Rating: half step', () => {
	it('puts the start half on the left of a left-to-right star', () => {
		const { container } = renderUI(<Rating aria-label="Score" step={0.5} defaultValue={2.5} />)

		const star = box(container, 'rating-star', 2)

		const [start, end] = [box(container, 'rating-half', 4), box(container, 'rating-half', 5)]

		const center = glyph(container, 2)

		expect(start.left).toBeNear(star.left, HALF_PIXEL)

		expect(end.right).toBeNear(star.right, HALF_PIXEL)

		expect(start.width).toBeNear(star.width / 2, HALF_PIXEL)

		// WCAG 2.5.8: each half is a 24px target.
		expect(start.width).toBeNear(24, HALF_PIXEL)

		expect(start.right).toBeNear(center.left + center.width / 2, HALF_PIXEL)

		expect(box(container, 'rating-fill', 2).left).toBeNear(center.left, HALF_PIXEL)
	})

	it('puts the start half on the right of a right-to-left star', () => {
		const { container } = renderUI(
			<div dir="rtl">
				<Rating aria-label="Score" step={0.5} defaultValue={2.5} />
			</div>,
		)

		const star = box(container, 'rating-star', 2)

		const [start, end] = [box(container, 'rating-half', 4), box(container, 'rating-half', 5)]

		expect(start.right).toBeNear(star.right, HALF_PIXEL)

		expect(end.left).toBeNear(star.left, HALF_PIXEL)

		// The part fill grows from the inline start, which is the right edge here.
		const fill = box(container, 'rating-fill', 2)

		const center = glyph(container, 2)

		expect(fill.right).toBeNear(center.right, HALF_PIXEL)

		expect(fill.width).toBeNear(center.width / 2, HALF_PIXEL)
	})

	it('moves one half on an arrow key', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Rating aria-label="Score" step={0.5} defaultValue={2.5} onValueChange={onValueChange} />,
		)

		const checked = container.querySelector<HTMLInputElement>('input:checked')

		checked?.focus()

		await userEvent.keyboard('{ArrowRight}')

		expect(onValueChange).toHaveBeenLastCalledWith(3)

		await userEvent.keyboard('{ArrowLeft}')

		expect(onValueChange).toHaveBeenLastCalledWith(2.5)
	})

	// The pointer rests on a star while a key moves the score. The stars then
	// draw the score that the key set, not the star under the pointer (B01-R6).
	it('draws the score of an arrow key while the pointer rests on a star', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Rating aria-label="Score" step={0.5} defaultValue={2.5} onValueChange={onValueChange} />,
		)

		// The end half of the second star, which sets 2.
		await userEvent.hover(
			container.querySelectorAll<HTMLElement>('[data-slot="rating-half"]')[3] as HTMLElement,
		)

		container.querySelector<HTMLInputElement>('input:checked')?.focus()

		await userEvent.keyboard('{ArrowRight}')

		expect(onValueChange).toHaveBeenLastCalledWith(3)

		const fills = [...container.querySelectorAll<HTMLElement>('[data-slot="rating-fill"]')]

		expect(fills.map((fill) => fill.style.width)).toEqual(['100%', '100%', '100%'])

		for (const fill of fills) expect(fill).not.toHaveClass('text-current/40')
	})

	// React runs a radio's click handler before its change handler. A press must
	// still keep the preview, so the score it sets recedes under the pointer.
	it('recedes the score that a click sets under the pointer', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<Rating aria-label="Score" step={0.5} defaultValue={2.5} onValueChange={onValueChange} />,
		)

		// The end half of the third star, which sets 3.
		await userEvent.click(
			container.querySelectorAll<HTMLElement>('[data-slot="rating-half"]')[5] as HTMLElement,
		)

		expect(onValueChange).toHaveBeenLastCalledWith(3)

		const fills = [...container.querySelectorAll<HTMLElement>('[data-slot="rating-fill"]')]

		expect(fills).toHaveLength(3)

		for (const fill of fills) expect(fill).toHaveClass('text-current/40')
	})

	it('moves to the next half on ArrowLeft in a right-to-left row', async () => {
		const onValueChange = vi.fn()

		const { container } = renderUI(
			<div dir="rtl">
				<Rating aria-label="Score" step={0.5} defaultValue={2.5} onValueChange={onValueChange} />
			</div>,
		)

		container.querySelector<HTMLInputElement>('input:checked')?.focus()

		await userEvent.keyboard('{ArrowLeft}')

		expect(onValueChange).toHaveBeenLastCalledWith(3)
	})
})
