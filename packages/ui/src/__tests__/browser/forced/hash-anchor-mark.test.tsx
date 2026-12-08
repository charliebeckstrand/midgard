import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { HashAnchor } from '../../../docs/kit/hash-anchor.tsx'
import { renderUI, screen } from '../../helpers'
import { frames } from '../../helpers/frames'
import { eachAuthorScheme, systemColor } from '../helpers/forced-colors'

/**
 * The hash anchor of a docs heading under forced colors. Out of forced colors,
 * the `#` mark shows the keyboard focus with its color. Forced colors give the
 * mark the color of a link in each state, so a `Highlight` outline shows the
 * focus there (WCAG 2.4.7), as one rectangle. The fine half is `../motion/hash-anchor-mark.test.tsx`.
 */
describe('HashAnchor under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('outlines the link on keyboard focus', async () => {
			renderUI(
				<>
					<button type="button">Before</button>
					<h2>
						<HashAnchor to="playground">Playground</HashAnchor>
					</h2>
				</>,
			)

			await frames()

			const link = screen.getByRole('link', { name: 'Playground' })

			screen.getByRole('button').focus()

			await userEvent.keyboard('{Tab}')

			expect(document.activeElement).toBe(link)

			const style = getComputedStyle(link)

			expect(style.outlineStyle).toBe('solid')

			expect(style.outlineWidth).toBe('2px')

			expect(style.outlineColor).toBe(systemColor('Highlight'))

			// The outline goes around the union of the boxes of the link. A mark
			// box that is taller or shorter than the text puts a step in it.
			const mark = (link.firstElementChild as HTMLElement).getBoundingClientRect()

			const text = link.getBoundingClientRect()

			expect([mark.top, mark.bottom]).toEqual([text.top, text.bottom])
		})
	})
})
