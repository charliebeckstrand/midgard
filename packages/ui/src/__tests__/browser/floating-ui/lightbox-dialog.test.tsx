import { beforeAll, describe, expect, it } from 'vitest'
import { page, userEvent } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Lightbox, LightboxEdge } from '../../../components/lightbox'
import { ReducedMotionContext } from '../../../primitives/motion/context'
import { createFixedStore } from '../../../utilities/emitter'
import { attach, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { frame } from '../../helpers/frames'
import { hydrate, serverMarkup } from '../../helpers/hydrate'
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

		await expect.poll(() => document.activeElement).toBe(viewer)
	})

	it('leaves the zoom keys to a field of the dialog', async () => {
		const { note } = await renderDialog()

		await userEvent.click(note)

		await userEvent.keyboard('1+0=')

		expect(note.value).toBe('1+0=')

		expect(document.querySelector('[data-zoomed]')).toBeNull()
	})
})

describe('Lightbox with a dialog beside it, open in the server render (real browser)', () => {
	beforeAll(() => page.viewport(1440, 900))

	const stack = (
		<>
			<Lightbox
				photos={[fieldPhoto('white')]}
				defaultIndex={0}
				details={{
					fallback: 'No photo',
					content: (
						<LightboxEdge>
							<span data-testid="record">Record</span>
						</LightboxEdge>
					),
				}}
			/>

			<Dialog defaultOpen>
				<DialogPanel aria-label="Edit">
					<input aria-label="Note" />
				</DialogPanel>
			</Dialog>
		</>
	)

	/** Where the dialog and the edge are, and how strong the dialog is. */
	const read = () => {
		const note = screen.getByLabelText('Note')

		const { left, top, width, height } = note.getBoundingClientRect()

		let opacity = 1

		for (let node: Element | null = note; node; node = node.parentElement) {
			opacity *= Number(getComputedStyle(node).opacity)
		}

		return {
			note: [left, top, width, height].map(Math.round).join(),
			record: Math.round(screen.getByTestId('record').getBoundingClientRect().left),
			opacity,
		}
	}

	async function restore() {
		const container = attach(serverMarkup(stack))

		const first = read()

		const { onRecoverableError } = hydrate(container, stack)

		return { container, first, onRecoverableError }
	}

	it('shows the two in their places from the first paint to the end of the hydration', async () => {
		const { container, first, onRecoverableError } = await restore()

		const seen = new Set<string>()

		for (let index = 0; index < 20; index += 1) {
			await frame()

			seen.add(JSON.stringify(read()))
		}

		expect(onRecoverableError).not.toHaveBeenCalled()

		expect(container.contains(screen.getByLabelText('Note'))).toBe(false)

		expect(first.opacity).toBe(1)

		expect([...seen]).toEqual([JSON.stringify(first)])
	})

	it('gives the focus to the dialog, hides the viewer, and then gives the focus to the viewer', async () => {
		await restore()

		const note = screen.getByLabelText('Note')

		const viewer = getSlot(document, 'lightbox')

		await waitFor(() => expect(document.activeElement).toBe(note.closest('[role="dialog"]')))

		await waitFor(() => expect(viewer.closest('[aria-hidden="true"]')).not.toBeNull())

		expect(note.closest('[aria-hidden="true"]')).toBeNull()

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(document.activeElement).toBe(viewer))

		// The viewer takes its keys at once.
		await userEvent.keyboard('{=}')

		await waitFor(() => expect(document.querySelector('[data-zoomed]')).not.toBeNull())
	})
})

it('dims the page behind the viewer once under a dialog', async () => {
	await renderDialog()

	await waitFor(() => expect(getSlot(document, 'lightbox')).toHaveAttribute('data-page-dim'))

	expect(getComputedStyle(getSlot(document, 'lightbox')).filter).toContain('brightness')

	// The layer of the blur shows the page, which is dim already.
	expect(getComputedStyle(getSlot(document, 'lightbox-blur')).filter).toBe('none')
})
