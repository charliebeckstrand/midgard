import { PresenceContext } from 'motion/react'
import type { ComponentProps, RefObject } from 'react'
import { createRef, useEffect, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { Confirm } from '../../../components/confirm'
import { Dialog, DialogBody, DialogPanel, DialogTitle } from '../../../components/dialog'
import { Popover, PopoverContent, PopoverTrigger } from '../../../components/popover'
import { Sheet, SheetPanel, SheetTitle } from '../../../components/sheet'
import { useFocusReturn } from '../../../primitives/focus/use-focus-return'
import { Overlay } from '../../../primitives/overlay/overlay'
import { fireEvent, renderUI, screen, waitFor } from '../../helpers'

/**
 * A surface that opened in the content of another surface, through the exit of
 * either one (real engine, real Motion). `AnimatePresence` holds the content of
 * a closed surface at its last open render, so a nested surface reads the
 * presence of the surface around it and closes with it.
 *
 * The instant Motion mock ends an exit in the commit that closes the surface,
 * so only this project can assert it.
 */
const button = (name: string) => screen.getByRole('button', { name })

const overlays = () => document.querySelectorAll('[data-slot="overlay"]')

describe('a surface in another surface (real engine, real Motion)', () => {
	it('runs the action of a nested Confirm once for two quick presses', async () => {
		const onConfirm = vi.fn()

		function App() {
			const [open, setOpen] = useState(true)

			const [asks, setAsks] = useState(true)

			return (
				<Dialog open={open} onOpenChange={setOpen}>
					<DialogPanel>
						<DialogTitle>Edit</DialogTitle>
						<Confirm
							open={asks}
							onOpenChange={setAsks}
							title="Delete the item?"
							confirm={{ label: 'Delete it' }}
							onConfirm={() => {
								onConfirm()

								setAsks(false)

								setOpen(false)
							}}
						/>
					</DialogPanel>
				</Dialog>
			)
		}

		renderUI(<App />)

		const confirm = await screen.findByRole('button', { name: 'Delete it' })

		confirm.focus()

		await userEvent.keyboard('{Enter}{Enter}')

		await waitFor(() => expect(overlays()).toHaveLength(0))

		expect(onConfirm).toHaveBeenCalledOnce()
	})

	it('gives the focus back to the outer trigger from a nested Popover that closes both', async () => {
		function App() {
			const [open, setOpen] = useState(false)

			return (
				<Popover open={open} onOpenChange={setOpen}>
					<PopoverTrigger>
						<Button>Outer</Button>
					</PopoverTrigger>
					<PopoverContent>
						<Popover>
							<PopoverTrigger>
								<Button>Inner</Button>
							</PopoverTrigger>
							<PopoverContent>
								<Button onClick={() => setOpen(false)}>Done</Button>
							</PopoverContent>
						</Popover>
					</PopoverContent>
				</Popover>
			)
		}

		renderUI(<App />)

		await userEvent.click(button('Outer'))

		await userEvent.click(await screen.findByRole('button', { name: 'Inner' }))

		await userEvent.click(await screen.findByRole('button', { name: 'Done' }))

		await waitFor(() => expect(screen.queryByText('Done')).toBeNull())

		expect(button('Outer')).toHaveFocus()
	})

	it('gives the focus back to a button in a Popover that the overlay covered', async () => {
		function App() {
			const [open, setOpen] = useState(false)

			return (
				<Sheet defaultOpen>
					<SheetPanel>
						<SheetTitle>Settings</SheetTitle>
						<Button>First</Button>
						<Popover>
							<PopoverTrigger>
								<Button>More</Button>
							</PopoverTrigger>
							<PopoverContent>
								<Button onClick={() => setOpen(true)}>Ask</Button>
							</PopoverContent>
						</Popover>
						<Dialog open={open} onOpenChange={setOpen}>
							<DialogPanel>
								<DialogTitle>Sure?</DialogTitle>
								<DialogBody>Text</DialogBody>
							</DialogPanel>
						</Dialog>
					</SheetPanel>
				</Sheet>
			)
		}

		renderUI(<App />)

		await userEvent.click(await screen.findByRole('button', { name: 'More' }))

		await userEvent.click(await screen.findByRole('button', { name: 'Ask' }))

		await screen.findByRole('dialog', { name: 'Sure?' })

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(overlays()).toHaveLength(1))

		await waitFor(() => expect(button('Ask')).toHaveFocus())
	})

	it('ends the exit of an overlay that its owner closes in the commit that opens it', async () => {
		const onCloseComplete = vi.fn()

		function App() {
			const [open, setOpen] = useState(false)

			useEffect(() => {
				if (open) setOpen(false)
			}, [open])

			return (
				<>
					<Button onClick={() => setOpen(true)}>Open</Button>
					<Overlay open={open} onOpenChange={setOpen} onCloseComplete={onCloseComplete}>
						<Button>Inside</Button>
					</Overlay>
				</>
			)
		}

		renderUI(<App />)

		fireEvent.click(button('Open'))

		await waitFor(() => expect(onCloseComplete).toHaveBeenCalledOnce())

		expect(getComputedStyle(document.body).overflow).not.toBe('hidden')

		expect(document.querySelector('[data-floating-ui-portal]')).toBeNull()
	})

	it('moves the focus into a modal Popover, so its trap holds Tab', async () => {
		renderUI(
			<>
				<Popover>
					<PopoverTrigger>
						<Button>Open</Button>
					</PopoverTrigger>
					<PopoverContent modal aria-label="Panel">
						<Button>Inside</Button>
					</PopoverContent>
				</Popover>
				<Button>After</Button>
			</>,
		)

		button('Open').focus()

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.getByRole('dialog', { name: 'Panel' })).toHaveFocus())

		await userEvent.keyboard('{Tab}')

		expect(button('Inside')).toHaveFocus()
	})
})

/** The presence that `AnimatePresence` gives to a layer that is open, or in its exit. */
function presence(isPresent: boolean): ComponentProps<typeof PresenceContext>['value'] {
	return { id: 'layer', isPresent, register: () => () => {} }
}

const getOpener = () => document.activeElement

/** A stand-in for a modal overlay that opened from `target`. */
function Layer({ target }: { target: RefObject<HTMLElement | null> }) {
	useFocusReturn(target, getOpener)

	return null
}

describe('the focus target of a closed overlay in a floating surface', () => {
	it.each([
		['at the close when the surface shows', false],
		['not at the close when the surface is hidden', true],
	])('takes the focus %s', async (_, hidden) => {
		const target = createRef<HTMLButtonElement>()

		const page = (open: boolean) => (
			<>
				<div data-slot="floating-surface" style={{ visibility: hidden ? 'hidden' : 'visible' }}>
					<button ref={target} type="button">
						Opener
					</button>
				</div>
				<PresenceContext value={presence(open)}>
					<Layer target={target} />
				</PresenceContext>
			</>
		)

		const { rerender } = renderUI(page(true))

		rerender(page(false))

		expect(document.activeElement).toBe(hidden ? document.body : target.current)
	})
})
