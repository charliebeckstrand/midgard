import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Control } from '../../components/control'
import { RangeSlider, Slider } from '../../components/slider'
import { allBySlot, getSlot, present, renderUI } from '../helpers'
import { holdRootClass } from './helpers/root-state'

/**
 * A `RangeSlider` thumb shows the rings of the thumb of `Slider` (`kata/slider.ts`), in each mode.
 *
 * Before, an invalid range thumb set `data-invalid` but kept its 1px rest ring, and a focused range
 * thumb kept the light-mode blue ring in dark mode. Each case reads the ring of the range thumb from
 * its `box-shadow`, and compares it with the width and the color that the `Slider` recipe names. A probe span gives
 * the color in each mode, so the case does not copy a color value. The invalid ring takes the shade
 * of the red series slot: red-600 in light mode and red-500 in dark mode. The focus ring is
 * blue-600 in light mode and blue-500 in dark mode, as `sen.focus` gives.
 *
 * The file runs in the real browser, because jsdom loads no stylesheet.
 */
describe('the RangeSlider thumb ring against the Slider thumb ring (real browser)', () => {
	function renderThumb(invalid: boolean) {
		const slider = <RangeSlider defaultValue={[20, 80]} />

		const { container } = renderUI(
			<>
				{invalid ? <Control severity="error">{slider}</Control> : slider}
				<span data-probe="red" className="text-red-600 dark:text-red-500" />
				<span data-probe="blue" className="text-blue-600 dark:text-blue-500" />
			</>,
		)

		const probe = (name: string) =>
			getComputedStyle(present(container.querySelector(`[data-probe="${name}"]`), name)).color

		const [lo] = allBySlot(container, 'slider-range-thumb')

		return { thumb: present(lo, 'the start thumb'), probe }
	}

	/** The ring layer of a Tailwind `box-shadow`: the one shadow with no offset and a spread. */
	const ring = (el: Element) =>
		getComputedStyle(el)
			.boxShadow.match(/([a-z]+\([^)]*\)) 0px 0px 0px ([1-9]\d*)px/)
			?.slice(1)

	describe.each([
		['light', false],
		['dark', true],
	])('%s', (_mode, dark) => {
		it('rings an invalid thumb in red at 2px', () => {
			if (dark) holdRootClass('dark')

			const { thumb, probe } = renderThumb(true)

			expect(ring(thumb)).toEqual([probe('red'), '2'])
		})

		it('rings a keyboard-focused thumb in the focus blue at 4px', async () => {
			if (dark) holdRootClass('dark')

			const { thumb, probe } = renderThumb(false)

			thumb.focus()

			await userEvent.keyboard('{ArrowRight}')

			expect(ring(thumb)).toEqual([probe('blue'), '4'])
		})

		// Before, the 2px of the invalid ring came later in the CSS than the 4px of the focus ring,
		// so an invalid thumb showed no focus.
		it('widens the red ring of an invalid thumb to 4px on focus', async () => {
			if (dark) holdRootClass('dark')

			const { thumb, probe } = renderThumb(true)

			await userEvent.keyboard('{Tab}')

			expect(document.activeElement).toBe(thumb)

			expect(ring(thumb)).toEqual([probe('red'), '4'])
		})

		it('widens the ring of an invalid Slider thumb to 4px on focus', async () => {
			if (dark) holdRootClass('dark')

			const { container } = renderUI(
				<Control severity="error">
					<Slider defaultValue={20} />
				</Control>,
			)

			const thumb = getSlot(container, 'slider-thumb')

			expect(ring(thumb)?.[1]).toBe('2')

			await userEvent.keyboard('{Tab}')

			expect(ring(thumb)?.[1]).toBe('4')
		})
	})
})
