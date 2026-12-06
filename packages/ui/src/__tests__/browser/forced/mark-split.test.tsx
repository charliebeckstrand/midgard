import { describe, expect, it } from 'vitest'
import { splitInk } from '../../../primitives/mark/mark-split'
import { renderUI, screen } from '../../helpers'
import { eachAuthorScheme } from '../helpers/forced-colors'

/**
 * Real-browser check of the split of the ink of a label under forced colors.
 * The mark has no fill there, so no label splits, and the label keeps the ink
 * of the system. `browser/mark-split.test.tsx` holds the split.
 */
describe('the split of the ink of a label under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('copies no label', () => {
			renderUI(
				<div style={{ display: 'flex' }}>
					<span data-testid="item" style={{ position: 'relative', padding: 8 }}>
						<span data-testid="mark" style={{ position: 'absolute', inset: 0 }} />
						<span data-mark-ink="row" style={{ position: 'relative' }}>
							Overview
						</span>
					</span>
				</div>,
			)

			const { left, top, width, height } = screen.getByTestId('item').getBoundingClientRect()

			const box = { left, top, width, height }

			const marker = screen.getByTestId('mark')

			// The label is of the scope and on the route, so only forced colors stop the split.
			expect(splitInk(marker, 'row', box, box)).toBeUndefined()

			expect(document.querySelector('[data-slot="mark-ink"]')).toBeNull()
		})
	})
})
