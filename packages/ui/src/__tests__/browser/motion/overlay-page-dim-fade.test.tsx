import { describe, expect, it } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { attach, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { readDim } from '../helpers/drawer-swipe'
import { sampleMotionFrames } from '../helpers/motion-frame'
import { holdRootClass } from '../helpers/root-state'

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

	it('dims the ground as much as the page in each frame of the open and the close', async () => {
		const page = attach(document.createElement('main'))

		const dialog = (open: boolean) => (
			<Dialog open={open} onOpenChange={() => {}}>
				<DialogPanel aria-label="Search">Body</DialogPanel>
			</Dialog>
		)

		const { rerender } = renderUI(dialog(true))

		const dims: { page: number; ground: number }[] = []

		const sampleUntil = (ended: () => boolean) =>
			sampleMotionFrames(() => {
				const { body } = document

				dims.push({
					page: readDim(page),
					ground: Number(getComputedStyle(body).getPropertyValue('--page-ground-dim')),
				})

				// A layer on the body would move each fixed element of the page.
				expect(getComputedStyle(body).willChange).toBe('auto')

				return ended()
			}, Boolean)

		await sampleUntil(() => !page.hasAttribute('data-page-dim-held'))

		rerender(dialog(false))

		await sampleUntil(() => !page.hasAttribute('data-page-dim'))

		expect(dims.filter((dim) => dim.page > 0 && dim.page < 0.5).length).toBeGreaterThan(2)

		for (const dim of dims) expect(dim.ground).toBeCloseTo(dim.page, 2)

		expect(document.body).not.toHaveAttribute('data-page-ground')
	})

	// An overlay under a second overlay is dim, as the rest of the page. When it
	// closes, it has no filter at once, while the second overlay stays. A filter
	// on its panel would hold the panel as it slides out, and WebKit on iOS
	// then clips the slide and drops frames.
	// The dim of dark mode has a more specific selector than the rule of a closed overlay.
	it.each([
		['light', 'blur(8px) invert(1) brightness(0.5) invert(1)'],
		['dark', 'blur(8px) brightness(0.5)'],
	])(
		'takes the dim off an overlay at once when it closes under a second overlay in %s',
		async (mode, filter) => {
			if (mode === 'dark') holdRootClass('dark')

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

			const panel = getSlot(screen.getByRole('dialog', { name: 'Lower' }), 'dialog')

			await waitFor(() => expect(getComputedStyle(panel).filter).toBe(filter))

			rerender(<Stack lower={false} />)

			expect(panel).toHaveAttribute('data-page-dim')

			expect(panel.isConnected).toBe(true)

			expect(getComputedStyle(panel).filter).toBe('none')

			// The panel keeps the layer that its exit moves.
			expect(panel.style.willChange).not.toBe('')

			expect(getComputedStyle(panel).willChange).toBe(panel.style.willChange)

			expect(panel.getAnimations()).toHaveLength(0)
		},
	)
})
