import { describe, expect, it } from 'vitest'
import { SwitchChoice } from '../../../components/switch'
import { getSlot, present, renderUI } from '../../helpers'
import { eachAuthorScheme } from '../helpers/forced-colors'
import { pixels } from '../helpers/forced-indicators'

const MODES = [
	{ value: 'ltl', label: 'LTL' },
	{ value: 'tl', label: 'TL' },
] as const

/**
 * The position of a three-way switch under forced colors (WCAG 1.4.11). Forced colors show the
 * native radio of each position. The dot of the checked radio is the position, so the thumb, whose
 * fill is then the color of the page, must not cover it.
 */
describe('SwitchChoice position under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it.each(['ltl', null, 'tl'] as const)('shows the dot of the checked radio at %s', (value) => {
			const { container } = renderUI(
				<SwitchChoice aria-label="Freight" options={MODES} value={value} />,
			)

			const radio = present(container.querySelector('input:checked'), 'the checked radio')

			const { appearance, opacity } = getComputedStyle(radio)

			expect({ appearance, opacity }).toEqual({ appearance: 'auto', opacity: '1' })

			expect(getSlot(container, 'switch-choice-thumb').checkVisibility()).toBe(false)
		})

		it('paints each position differently', async () => {
			const at = (value: 'ltl' | 'tl' | null) =>
				pixels(<SwitchChoice aria-label="Freight" options={MODES} value={value} />)

			const painted = [await at('ltl'), await at(null), await at('tl')]

			expect(new Set(painted).size).toBe(3)
		})
	})
})
