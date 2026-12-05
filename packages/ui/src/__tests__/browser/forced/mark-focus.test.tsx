import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Toolbar } from '../../../components/toolbar'
import { UIProvider } from '../../../providers/ui'
import { renderUI, screen } from '../../helpers'
import { nextPaint } from '../../helpers/frames'
import { eachAuthorScheme } from '../helpers/forced-colors'

/**
 * Real-browser check of the focus ring that travels, for a reader under forced colors. The
 * focus moves with no ring that travels, and the CSS ring of the new element
 * shows at once. `motion/mark-focus.test.tsx` holds the travel.
 */
describe('the focus ring of the document under forced colors (real browser)', () => {
	eachAuthorScheme(() => {
		it('does not travel on an arrow key in a roving container', async () => {
			renderUI(
				<UIProvider>
					<Toolbar aria-label="Tools" style={{ gap: 240 }}>
						<Button>First</Button>
						<Button>Second</Button>
					</Toolbar>
				</UIProvider>,
			)

			await userEvent.keyboard('{Tab}')

			await nextPaint()

			await userEvent.keyboard('{ArrowRight}')

			const second = screen.getByRole('button', { name: 'Second' })

			expect(document.activeElement).toBe(second)

			expect(document.querySelector('[data-slot="focus-mark"]')).toBeNull()

			expect(second.dataset.focusArriving).toBeUndefined()
		})
	})
})
