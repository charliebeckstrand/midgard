import { describe, expect, it } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { attach, renderUI, screen, waitFor } from '../../helpers'
import { sampleMotionFrames } from '../helpers/motion-frame'

/**
 * The filter of the page as an overlay opens and closes, in each frame.
 *
 * Here because the other browser projects mock `motion/react`, and the exit
 * then completes at once.
 */
describe('page dim through the open and the close', () => {
	// `invert(0.5)` paints each color as the same gray, so a fade that takes the
	// filter from `none` flashes the page gray.
	it('keeps the inverts whole in each frame of the open and the close', async () => {
		const page = attach(document.createElement('main'))

		const dialog = (open: boolean) => (
			<Dialog open={open} onOpenChange={() => {}}>
				<DialogPanel aria-label="Search">Body</DialogPanel>
			</Dialog>
		)

		const { rerender } = renderUI(dialog(true))

		const filters: string[] = []

		const sampleUntil = (ended: () => boolean) =>
			sampleMotionFrames(() => {
				filters.push(getComputedStyle(page).filter)

				return ended()
			}, Boolean)

		await sampleUntil(() => !page.hasAttribute('data-page-dim-held'))

		rerender(dialog(false))

		await sampleUntil(() => !page.hasAttribute('data-page-dim'))

		const painted = filters.filter((filter) => filter !== 'none')

		expect(painted.length).toBeGreaterThan(2)

		expect(painted.filter((filter) => filter.split('invert(1)').length !== 3)).toEqual([])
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
