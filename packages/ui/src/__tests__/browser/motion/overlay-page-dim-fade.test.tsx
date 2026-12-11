import { describe, expect, it } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { attach, renderUI, waitFor } from '../../helpers'

/**
 * The dim of the page under an overlay fades out with the exit of the
 * overlay. The mark stays on the page through the change to `clear`, so the
 * `transition` of the mark is in place when the filter changes.
 *
 * Here because the other browser projects mock `motion/react`, and the exit
 * then completes at once.
 */
describe('page dim at the close', () => {
	it('fades the filter out', async () => {
		const page = attach(document.createElement('main'))

		const dialog = (open: boolean) => (
			<Dialog open={open} onOpenChange={() => {}}>
				<DialogPanel aria-label="Search">Body</DialogPanel>
			</Dialog>
		)

		const { rerender } = renderUI(dialog(true))

		await waitFor(() =>
			expect(getComputedStyle(page).filter).toBe('blur(8px) invert(1) brightness(0.5) invert(1)'),
		)

		rerender(dialog(false))

		expect(page).toHaveAttribute('data-page-dim', 'clear')

		expect(page.getAnimations()).toHaveLength(1)
	})
})
