import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Lightbox } from '../../../components/lightbox'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { createFixedStore } from '../../../utilities/emitter'
import { getSlot, renderUI, screen } from '../../helpers'
import { fieldPhoto } from '../helpers/lightbox'

/**
 * A `Dialog` in the panel of a `Lightbox`, with the two open from the start, as a link opens
 * them.
 *
 * Rides the real Floating UI, because the dialog must be in a portal of its own.
 */
async function renderDialog() {
	renderUI(
		<ReducedMotionContext value={createFixedStore(true)}>
			<Lightbox
				photos={[fieldPhoto('white')]}
				defaultIndex={0}
				details={{
					fallback: 'No photo',
					content: (
						<Dialog defaultOpen>
							<DialogPanel aria-label="Edit">
								<input aria-label="Note" />
							</DialogPanel>
						</Dialog>
					),
				}}
			/>
		</ReducedMotionContext>,
	)

	const note = await screen.findByRole<HTMLInputElement>('textbox', { name: 'Note' })

	const viewer = getSlot(document, 'lightbox')

	expect(viewer).not.toContainElement(note)

	return { note, viewer }
}

describe('Lightbox with a dialog open from its panel (real browser)', () => {
	beforeAll(() => page.viewport(1440, 900))

	it('gives the focus to the dialog, and then back to the viewer', async () => {
		const { note, viewer } = await renderDialog()

		await expect.poll(() => document.activeElement?.contains(note)).toBe(true)

		expect(document.activeElement).not.toBe(document.body)

		await userEvent.keyboard('{Escape}')

		await expect.poll(() => note.isConnected).toBe(false)

		await expect
			.poll(() => document.activeElement?.closest('[data-slot="overlay"]')?.contains(viewer))
			.toBe(true)
	})

	it('leaves the zoom keys to a field of the dialog', async () => {
		const { note } = await renderDialog()

		await userEvent.click(note)

		await userEvent.keyboard('1+0=')

		expect(note.value).toBe('1+0=')

		expect(document.querySelector('[data-zoomed]')).toBeNull()
	})
})
