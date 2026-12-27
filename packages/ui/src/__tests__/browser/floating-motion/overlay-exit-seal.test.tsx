import { useState } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Confirm } from '../../../components/confirm'
import { Overlay } from '../../../primitives/overlay/overlay'
import { act, fireEvent, noop, renderUI, screen, waitFor } from '../../helpers'
import { ExitPanel } from '../helpers/exit-panel'

/**
 * A modal overlay seals the page only while it is open. A closed overlay stays
 * on screen for its exit, and it is `inert` for that time. If the page stays
 * `aria-hidden` too, assistive technology finds no content until the exit
 * completes. The focus goes back to the trigger at the close, not at unmount,
 * so it never stays on `<body>` for the exit (WCAG 2.4.3). The trigger takes no
 * Enter and no Space until the exit completes, so a fast second Enter does not
 * press the trigger.
 *
 * The real engine and real Motion are necessary. The mocked engine has no
 * focus manager, so nothing marks the page. The instant Motion mock removes
 * the overlay in the commit that closes it, so no exit occurs.
 *
 * The close goes through `fireEvent`, which commits in the same task, so the
 * checks run inside the exit.
 */
const root = () => document.querySelector('[data-slot="overlay"]')

const gone = () => waitFor(() => expect(root()).toBeNull())

/** The page by its text: a sealed page has no accessible name. */
const trigger = () => screen.getByText('Open').closest('button') as HTMLElement

const sealed = (element: Element) => element.closest('[aria-hidden="true"], [inert]') !== null

function App() {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Button onClick={() => setOpen(true)}>Open</Button>
			<Overlay open={open} onOpenChange={setOpen}>
				<ExitPanel>
					<div>
						<Button onClick={() => setOpen(false)}>Close</Button>
					</div>
				</ExitPanel>
			</Overlay>
		</>
	)
}

/** An app Confirm: the handler runs the action and closes the dialog. */
function DeleteApp({ onOpen, onDelete }: { onOpen: () => void; onDelete: () => void }) {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Button
				onClick={() => {
					onOpen()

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

/** A page button, an overlay, and a second overlay that mounts above the first. */
function Stack({ lower, upper }: { lower: boolean; upper: boolean }) {
	return (
		<>
			<button type="button">Page</button>
			<Overlay open={lower} onOpenChange={noop}>
				<ExitPanel>
					<button type="button">Lower</button>
				</ExitPanel>
			</Overlay>
			<Overlay open={upper} onOpenChange={noop}>
				<ExitPanel>
					<button type="button">Upper</button>
				</ExitPanel>
			</Overlay>
		</>
	)
}

/** An overlay in a container, under a tab strip whose press closes the overlay. */
function ScopedApp() {
	const [open, setOpen] = useState(false)

	const [box, setBox] = useState<HTMLDivElement | null>(null)

	return (
		<>
			<Button onClick={() => setOpen(false)}>Tab strip</Button>
			<div ref={setBox} className="relative h-64 w-96">
				<Button onClick={() => setOpen(true)}>Open</Button>
				{box && (
					<Overlay open={open} onOpenChange={setOpen} container={box}>
						<ExitPanel>
							<Button>Inside</Button>
						</ExitPanel>
					</Overlay>
				)}
			</div>
		</>
	)
}

describe('Overlay exit seal (real engine, real Motion)', () => {
	it('gives the page back to assistive technology at the close, not at unmount', async () => {
		renderUI(<App />)

		await userEvent.click(trigger())

		const close = await waitFor(() => screen.getByRole('button', { name: 'Close' }))

		await waitFor(() => expect(sealed(trigger())).toBe(true))

		fireEvent.click(close)

		// The overlay is in its exit, and only the overlay is sealed.
		expect(root()).not.toBeNull()

		expect(root()).toHaveAttribute('inert')

		expect(sealed(trigger())).toBe(false)

		expect(trigger()).toHaveFocus()

		await gone()

		expect(trigger()).toHaveFocus()
	})

	it('seals the page again for a reopen during the exit', async () => {
		const overlay = (open: boolean) => (
			<>
				<button type="button">page</button>
				<Overlay open={open} onOpenChange={noop}>
					<ExitPanel>
						<button type="button">inside</button>
					</ExitPanel>
				</Overlay>
			</>
		)

		const { rerender } = renderUI(overlay(true))

		const page = screen.getByText('page')

		await waitFor(() => expect(sealed(page)).toBe(true))

		rerender(overlay(false))

		expect(sealed(page)).toBe(false)

		rerender(overlay(true))

		await waitFor(() => expect(sealed(page)).toBe(true))
	})

	it('gives the focus back during the exit of a close by Escape', async () => {
		renderUI(<App />)

		trigger().focus()

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(sealed(trigger())).toBe(true))

		// Each element that takes the focus from the close to the unmount.
		const focused: Element[] = []

		const onFocusIn = (event: FocusEvent) => focused.push(event.target as Element)

		document.addEventListener('focusin', onFocusIn)

		onTestFinished(() => document.removeEventListener('focusin', onFocusIn))

		await userEvent.keyboard('{Escape}')

		expect(root()).not.toBeNull()

		expect(trigger()).toHaveFocus()

		expect(trigger().matches(':focus-visible')).toBe(true)

		await gone()

		expect(trigger()).toHaveFocus()

		expect(focused).toEqual([trigger()])
	})

	it('does not open the Confirm again for two quick Enter presses on the confirm button', async () => {
		const onOpen = vi.fn()

		const onDelete = vi.fn()

		renderUI(<DeleteApp onOpen={onOpen} onDelete={onDelete} />)

		await userEvent.click(screen.getByRole('button', { name: 'Delete' }))

		const confirm = await waitFor(() => screen.getByRole('button', { name: 'Delete it' }))

		confirm.focus()

		await userEvent.keyboard('{Enter}{Enter}')

		await gone()

		expect(onDelete).toHaveBeenCalledOnce()

		expect(onOpen).toHaveBeenCalledOnce()

		expect(screen.getByRole('button', { name: 'Delete' })).toHaveFocus()
	})

	// The first frame of an open can be late, so the close can come before the Confirm
	// shows. The trigger then waits for the exit too. A key event from a script needs no
	// time, so the exit cannot end before it.
	it('does not open the Confirm again for a second Enter after a close before its first frame', async () => {
		renderUI(<DeleteApp onOpen={noop} onDelete={noop} />)

		const button = screen.getByRole('button', { name: 'Delete' })

		button.focus()

		fireEvent.click(button)

		// The microtasks of the open move the focus into the Confirm.
		await act(async () => {})

		expect(root()).toHaveFocus()

		fireEvent.click(screen.getByText('Delete it'))

		await act(async () => {})

		expect(button).toHaveFocus()

		// `fireEvent` gives `false` for a key that has no default action.
		expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(false)

		await gone()

		expect(fireEvent.keyDown(button, { key: 'Enter' })).toBe(true)
	})

	// An overlay above that is in its exit owns the focus no longer. The lower
	// overlay thus gives the focus back at its own close, and not only at the
	// unmount of the upper overlay.
	it('gives the focus back at the close while an overlay above it exits', async () => {
		const { rerender } = renderUI(<Stack lower={false} upper={false} />)

		const page = screen.getByText('Page')

		page.focus()

		rerender(<Stack lower upper={false} />)

		act(() => screen.getByText('Lower').focus())

		rerender(<Stack lower upper />)

		act(() => screen.getByText('Upper').focus())

		rerender(<Stack lower upper={false} />)

		rerender(<Stack lower={false} upper={false} />)

		// Both overlays are in their exit.
		expect(document.querySelectorAll('[data-slot="overlay"]')).toHaveLength(2)

		expect(page).toHaveFocus()

		await gone()

		expect(page).toHaveFocus()
	})

	// The page outside a container stays in the tab order. A press there that
	// closes the overlay keeps the focus on the pressed control.
	it('keeps the focus that left a scoped overlay before its close', async () => {
		renderUI(<ScopedApp />)

		await userEvent.click(trigger())

		await waitFor(() => expect(sealed(trigger())).toBe(true))

		const strip = screen.getByRole('button', { name: 'Tab strip' })

		strip.focus()

		fireEvent.click(strip)

		expect(root()).not.toBeNull()

		expect(strip).toHaveFocus()

		await gone()

		expect(strip).toHaveFocus()
	})
})
