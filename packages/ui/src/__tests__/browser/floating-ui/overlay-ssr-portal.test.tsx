import { describe, expect, it } from 'vitest'
import { Drawer, DrawerPanel } from '../../../components/drawer'
import { attach, bySlot, present, waitFor } from '../../helpers'
import { frame } from '../../helpers/frames'
import { hydrate, serverMarkup } from '../../helpers/hydrate'

/**
 * An overlay that is open in the server render is in the server HTML, in place.
 * Hydration moves it into the portal.
 *
 * Here because the jsdom projects and the other browser projects mock
 * `@floating-ui/react`, and that mock renders `FloatingPortal` in place. Thus
 * the move does not occur there. The real engine builds the portal node in a
 * layout effect, so the move must commit before a paint: no frame may lack the
 * panel.
 */
const panel = () => present(bySlot(document.body, 'drawer'), '[data-slot="drawer"]')

const drawer = (
	<Drawer open onOpenChange={() => {}}>
		<DrawerPanel aria-label="Restored">
			<button type="button">inside</button>
		</DrawerPanel>
	</Drawer>
)

describe('Overlay open in the server render (real floating-ui)', () => {
	it('moves the panel from the server HTML into the portal, with no frame that lacks it', async () => {
		const container = attach(serverMarkup(drawer))

		expect(container.contains(panel())).toBe(true)

		// One sample for each frame from the server paint to the move.
		const frames: boolean[] = []

		let sampling = true

		const sample = () => {
			frames.push(bySlot(document.body, 'drawer') !== null)

			if (sampling) requestAnimationFrame(sample)
		}

		requestAnimationFrame(sample)

		const { onRecoverableError, consoleError } = hydrate(container, drawer)

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(consoleError).not.toHaveBeenCalled()

		await waitFor(() => expect(panel().closest('[data-floating-ui-portal]')).not.toBeNull())

		await frame()

		sampling = false

		expect(container.contains(panel())).toBe(false)

		expect(document.querySelectorAll('[data-slot="drawer"]')).toHaveLength(1)

		expect(frames).not.toContain(false)

		// The overlay focuses its dialog, the root that holds the panel.
		await waitFor(() => expect(document.activeElement).toBe(panel().closest('[role="dialog"]')))
	})
	// The server painted the page under a scrim. A dim of the page in its place
	// would fade in at hydration, so the restored overlay keeps its scrim.
	it('keeps the scrim of the server paint, and dims no page', async () => {
		const page = attach(document.createElement('main'))

		const container = attach(serverMarkup(drawer))

		hydrate(container, drawer)

		await waitFor(() => expect(panel().closest('[data-floating-ui-portal]')).not.toBeNull())

		await frame()

		const backdrop = bySlot(document.body, 'overlay-backdrop')

		expect(backdrop?.className).not.toBe('absolute inset-0')

		expect(page).not.toHaveAttribute('data-page-dim')

		expect(container).not.toHaveAttribute('data-page-dim')
	})
})
