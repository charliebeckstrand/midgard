import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { CommandPalette, CommandPaletteItem } from '../../../components/command-palette'
import { Confirm } from '../../../components/confirm'
import { Overlay } from '../../../primitives/overlay/overlay'
import { getSlot, renderUI, screen, waitFor } from '../../helpers'
import { holdTweens, waitForOverlayRest } from '../helpers/motion-frame'

/**
 * A closed overlay stays on screen for its 150 ms exit, and `AnimatePresence`
 * keeps the subtree of the last open render. Overlay makes the root `inert` for
 * the exit and moves the focus out. Thus a second press or a second Enter in
 * that time does not run a handler again.
 *
 * Real Motion is necessary: the instant mock removes the node in the commit
 * that closes it, so no exit occurs.
 */
const root = () => getSlot(document, 'overlay')

const gone = () => waitFor(() => expect(document.querySelector('[data-slot="overlay"]')).toBeNull())

/**
 * Sends `input`, a double press, and holds the exit from the frame that starts
 * it until `input` ends. Then the exit goes on.
 *
 * Each press is a round trip to the browser. Under load, the time between the
 * two presses can be longer than the exit. The overlay then leaves before the
 * second press, and the focus goes back to the trigger. A second Enter then
 * presses the trigger, and the dialog opens again. A second click lands on the
 * page and tests no guard. The hold keeps the second press in the exit.
 */
async function pressInExit(input: () => Promise<unknown>) {
	const overlay = root()

	// The overlay is at rest before the input, so each tween in it is the exit.
	const held = await holdTweens(() => overlay.getAnimations({ subtree: true }), 0, {
		during: input,
	})

	for (const tween of held) tween.play()
}

/** An app Confirm: the handler runs the action and closes the dialog. */
function DeleteApp({ onDelete, onOpen }: { onDelete: () => void; onOpen?: () => void }) {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Button
				onClick={() => {
					onOpen?.()

					setOpen(true)
				}}
			>
				Delete
			</Button>
			<Confirm
				open={open}
				onOpenChange={setOpen}
				title="Delete the item?"
				confirm={{ label: 'Delete it' }}
				onConfirm={() => {
					onDelete()

					setOpen(false)
				}}
			/>
		</>
	)
}

function PaletteApp({ onRun }: { onRun: () => void }) {
	const [open, setOpen] = useState(true)

	return (
		<CommandPalette open={open} onOpenChange={setOpen}>
			<CommandPaletteItem onAction={onRun}>Run</CommandPaletteItem>
		</CommandPalette>
	)
}

async function openConfirm() {
	await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

	const confirm = await waitFor(() => screen.getByRole('button', { name: 'Delete it' }))

	// The dialog slides in. A click on a moving button can release off the button.
	await waitForOverlayRest(confirm)

	return confirm
}

describe('Overlay exit guard (real Motion)', () => {
	it('makes the root inert for the exit and live again on a reopen', () => {
		const overlay = (open: boolean) => (
			<Overlay open={open} onOpenChange={() => {}}>
				<button type="button">inside</button>
			</Overlay>
		)

		const { rerender } = renderUI(overlay(true))

		const node = root()

		expect(node).not.toHaveAttribute('inert')

		rerender(overlay(false))

		// The node stays for the exit, and it takes no input.
		expect(root()).toBe(node)

		expect(node).toHaveAttribute('inert')

		rerender(overlay(true))

		// A reopen during the exit keeps the same node, so the guard must go.
		expect(root()).toBe(node)

		expect(node).not.toHaveAttribute('inert')
	})

	// A release at the start of the exit changes the overflow of the body, so the
	// browser lays out and paints the page again under the exit animation. On a
	// page with many large photos, that paint decodes them again, and the
	// Lightbox close drops frames.
	it('holds the scroll lock through the exit', async () => {
		const overlay = (open: boolean) => (
			<Overlay open={open} onOpenChange={() => {}}>
				<button type="button">inside</button>
			</Overlay>
		)

		const { rerender } = renderUI(overlay(true))

		rerender(overlay(false))

		expect(root()).toBeInTheDocument()

		expect(document.body.style.overflow).toBe('hidden')

		await gone()

		expect(document.body.style.overflow).toBe('')
	})

	it('runs onConfirm once for a double click on the confirm button', async () => {
		const onDelete = vi.fn()

		renderUI(<DeleteApp onDelete={onDelete} />)

		const confirm = await openConfirm()

		await pressInExit(() => userEvent.dblClick(confirm))

		await gone()

		expect(onDelete).toHaveBeenCalledOnce()
	})

	it('runs onConfirm once for two quick Enter presses on the confirm button', async () => {
		const onDelete = vi.fn()

		renderUI(<DeleteApp onDelete={onDelete} />)

		const confirm = await openConfirm()

		confirm.focus()

		await pressInExit(() => userEvent.keyboard('{Enter}{Enter}'))

		await gone()

		expect(onDelete).toHaveBeenCalledOnce()
	})

	// The focus goes back to the trigger at the close, and the trigger takes no
	// activation key until the exit completes.
	it.for([
		{ keys: '{Enter}{Enter}', name: 'Enter' },
		{ keys: '[Space][Space]', name: 'Space' },
	])('does not press the trigger for two quick $name presses', async ({ keys }) => {
		const onDelete = vi.fn()

		const onOpen = vi.fn()

		renderUI(<DeleteApp onDelete={onDelete} onOpen={onOpen} />)

		const confirm = await openConfirm()

		confirm.focus()

		await pressInExit(() => userEvent.keyboard(keys))

		await gone()

		expect(onDelete).toHaveBeenCalledOnce()

		expect(onOpen).toHaveBeenCalledOnce()

		expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()
	})

	it('runs onAction once for a double click on a palette item', async () => {
		const onRun = vi.fn()

		renderUI(<PaletteApp onRun={onRun} />)

		const run = await waitFor(() => screen.getByRole('option', { name: 'Run' }))

		await waitForOverlayRest(run)

		await pressInExit(() => userEvent.dblClick(run))

		await gone()

		expect(onRun).toHaveBeenCalledOnce()
	})
})
