import { describe, expect, it } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { attach, renderUI, screen, waitFor } from '../../helpers'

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

	// An overlay under a second overlay is dim, as the rest of the page. When it
	// closes, it has no filter at once, while the second overlay stays. A filter
	// on its root would hold its panel as the panel slides out, and WebKit on iOS
	// then clips the slide and drops frames.
	it('takes the dim off an overlay at once when it closes under a second overlay', async () => {
		function Stack({ lower }: { lower: boolean }) {
			return (
				<>
					<Dialog open={lower} onOpenChange={() => {}}>
						<DialogPanel aria-label="Lower">Lower</DialogPanel>
					</Dialog>
					<Dialog open onOpenChange={() => {}}>
						<DialogPanel aria-label="Upper">Upper</DialogPanel>
					</Dialog>
				</>
			)
		}

		const { rerender } = renderUI(<Stack lower />)

		const root = screen.getByRole('dialog', { name: 'Lower' }).closest('[data-slot="overlay"]')

		if (!root) throw new Error('no overlay root')

		await waitFor(() =>
			expect(getComputedStyle(root).filter).toBe('blur(8px) invert(1) brightness(0.5) invert(1)'),
		)

		rerender(<Stack lower={false} />)

		expect(root).toHaveAttribute('data-page-dim')

		expect(root.isConnected).toBe(true)

		expect(getComputedStyle(root).filter).toBe('none')

		expect(root.getAnimations()).toHaveLength(0)
	})
})
