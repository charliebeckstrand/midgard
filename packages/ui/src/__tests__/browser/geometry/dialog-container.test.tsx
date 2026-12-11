import { describe, expect, it } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { attach, getSlot, renderUI, waitFor } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'

/**
 * A Dialog with a `container` stays in the box of that container. The overlay
 * root is `absolute` in a container. The layout wrapper of the panel must also
 * be `absolute`, because a `fixed` wrapper puts the panel against the viewport.
 */
describe('Dialog in a container', () => {
	it('puts the panel inside the container, not against the viewport', async () => {
		const host = attach(document.createElement('div'))

		host.className = 'relative ms-10 mt-20 h-60 w-72 overflow-hidden'

		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel container={host} aria-label="Scoped">
					<p>Scoped content</p>
				</DialogPanel>
			</Dialog>,
		)

		const panel = getSlot(document.body, 'dialog')

		const frame = host.getBoundingClientRect()

		// The panel floats in the middle of the container.
		await waitFor(() => {
			const box = panel.getBoundingClientRect()

			expect(box.top - frame.top).toBeNear(frame.bottom - box.bottom, HALF_PIXEL)
		})

		expect(frame).toContainBox(panel.getBoundingClientRect())
	})
})
