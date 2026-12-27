import { useRef, useState } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { CommandPalette, CommandPaletteItem } from '../../../components/command-palette'
import { Confirm } from '../../../components/confirm'
import { Input } from '../../../components/input'
import { Overlay } from '../../../primitives/overlay/overlay'
import { act, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { ExitPanel } from '../helpers/exit-panel'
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

/** An overlay that gives the focus back to a text field. */
function FieldApp() {
	const [open, setOpen] = useState(true)

	const field = useRef<HTMLInputElement>(null)

	return (
		<>
			<Input ref={field} aria-label="Note" />
			<Overlay open={open} onOpenChange={setOpen} returnFocusTo={field}>
				<ExitPanel>
					<Button onClick={() => setOpen(false)}>Close</Button>
				</ExitPanel>
			</Overlay>
		</>
	)
}

async function openConfirm() {
	await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

	const confirm = await waitFor(() => screen.getByRole('button', { name: 'Delete it' }))

	// The click waits until the dialog is at rest.
	await waitForOverlayRest(confirm)

	return confirm
}

describe('Overlay exit guard (real Motion)', () => {
	it('makes the root inert for the exit and live again on a reopen', () => {
		const overlay = (open: boolean) => (
			<Overlay open={open} onOpenChange={() => {}}>
				<ExitPanel>
					<button type="button">inside</button>
				</ExitPanel>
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
				<ExitPanel>
					<button type="button">inside</button>
				</ExitPanel>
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

	it('lets a text field that gets the focus take a typed Space in the exit', async () => {
		renderUI(<FieldApp />)

		const close = await waitFor(() => screen.getByRole('button', { name: 'Close' }))

		await waitForOverlayRest(close)

		close.focus()

		await pressInExit(() => userEvent.keyboard('{Enter}a b'))

		await gone()

		expect(screen.getByRole('textbox', { name: 'Note' })).toHaveValue('a b')
	})

	it('ends the hold of the trigger at a reopen in the exit', async () => {
		const onOpen = vi.fn()

		renderUI(<DeleteApp onDelete={() => {}} onOpen={onOpen} />)

		const trigger = screen.getByRole('button', { name: 'Delete' })

		const confirm = await openConfirm()

		// Escape closes, a click opens again in the exit, and Escape closes again.
		await pressInExit(async () => {
			confirm.focus()

			await userEvent.keyboard('{Escape}')

			expect(trigger).toHaveFocus()

			await userEvent.click(trigger)

			await waitFor(() => expect(root()).not.toHaveAttribute('inert'))

			act(() => screen.getByRole('button', { name: 'Delete it' }).focus())

			await userEvent.keyboard('{Escape}')
		})

		await gone()

		expect(trigger).toHaveFocus()

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.getByRole('button', { name: 'Delete it' })).toBeVisible())

		expect(onOpen).toHaveBeenCalledTimes(3)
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

	// A button takes a Space press on the release of the key, so the hold stops
	// the release of each key that it held. The first release comes from the
	// press of the confirm button, which the hold did not see go down.
	it('stops the release of a held key at the trigger', async () => {
		renderUI(<DeleteApp onDelete={() => {}} />)

		const releases: string[] = []

		screen
			.getByRole('button', { name: 'Delete' })
			.addEventListener('keyup', (event) => releases.push(event.key))

		const confirm = await openConfirm()

		confirm.focus()

		await pressInExit(() => userEvent.keyboard('{Enter}{Enter}'))

		await gone()

		expect(releases).toEqual(['Enter'])
	})

	it('holds the keys of the trigger only', async () => {
		const onNext = vi.fn()

		renderUI(
			<>
				<DeleteApp onDelete={() => {}} />
				<Button onClick={onNext}>Next</Button>
			</>,
		)

		const next = screen.getByRole('button', { name: 'Next' })

		const confirm = await openConfirm()

		await pressInExit(async () => {
			confirm.focus()

			await userEvent.keyboard('{Escape}')

			act(() => next.focus())

			await userEvent.keyboard('{Enter}')
		})

		await gone()

		expect(onNext).toHaveBeenCalledOnce()
	})

	// With no element to take the focus back, the focus stays on `<body>`, and
	// the keys of the page go on.
	it('holds no key on the body', async () => {
		const overlay = (open: boolean) => (
			<Overlay open={open} onOpenChange={() => {}}>
				<ExitPanel>
					<button type="button">inside</button>
				</ExitPanel>
			</Overlay>
		)

		const { rerender } = renderUI(overlay(true))

		await waitForOverlayRest(screen.getByText('inside'))

		const keys: string[] = []

		const onKey = (event: KeyboardEvent) => keys.push(event.key)

		document.addEventListener('keydown', onKey)

		onTestFinished(() => document.removeEventListener('keydown', onKey))

		await pressInExit(async () => {
			rerender(overlay(false))

			expect(document.body).toHaveFocus()

			await userEvent.keyboard('{Enter}')
		})

		await gone()

		expect(keys).toEqual(['Enter'])
	})
})
