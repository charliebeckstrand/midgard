import { useRef, useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Button } from '../../../components/button'
import { CommandPalette, CommandPaletteItem } from '../../../components/command-palette'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { act, getSlot, renderUI, screen, waitFor } from '../../helpers'

/**
 * A panel that slides in starts outside the view. On iOS, a focus on an
 * element that is outside the view scrolls the nearest scroll container, also
 * with `preventScroll`. Thus the panel gives the focus to its `initialFocus`
 * when the slide lands, and the target is in the view at the focus. Until
 * then, the dialog root, which does not move, has the focus.
 *
 * A field that opens the on-screen keyboard is the exception. iOS opens the
 * keyboard only for a focus in the press that opened the panel, so the field
 * takes the focus at the open.
 *
 * Real Motion is necessary: the Motion mock lands the slide on the next frame.
 */
describe('sliding panel initial focus', () => {
	const rects: DOMRect[] = []

	const focused: Element[] = []

	const record = (event: FocusEvent) => {
		if (!(event.target instanceof Element)) return

		focused.push(event.target)

		rects.push(event.target.getBoundingClientRect())
	}

	afterEach(() => {
		document.removeEventListener('focusin', record)

		rects.length = 0

		focused.length = 0
	})

	it('focuses the initialFocus of a drawer when it lands in the view', async () => {
		document.addEventListener('focusin', record)

		function WithInitialFocus() {
			const ref = useRef<HTMLButtonElement>(null)

			return (
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel aria-label="Search" initialFocus={ref}>
						<DrawerTitle>Search</DrawerTitle>
						<DrawerBody>
							<Button ref={ref}>Apply</Button>
						</DrawerBody>
					</DrawerPanel>
				</Drawer>
			)
		}

		renderUI(<WithInitialFocus />)

		// The root holds the focus while the drawer slides.
		await waitFor(() => expect(screen.getByRole('dialog', { name: 'Search' })).toHaveFocus())

		const target = screen.getByRole('button', { name: 'Apply' })

		await waitFor(() => expect(target).toHaveFocus())

		expect(focused).toEqual([screen.getByRole('dialog', { name: 'Search' }), target])

		expect(rects[1]?.bottom).toBeLessThanOrEqual(window.innerHeight)
	})

	it('focuses a field initialFocus at the open, before the drawer lands', async () => {
		document.addEventListener('focusin', record)

		let landed = false

		function WithField() {
			const ref = useRef<HTMLInputElement>(null)

			return (
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel
						aria-label="Search"
						initialFocus={ref}
						onOpenComplete={() => {
							landed = true
						}}
					>
						<DrawerTitle>Search</DrawerTitle>
						<DrawerBody>
							<Input ref={ref} aria-label="Query" />
						</DrawerBody>
					</DrawerPanel>
				</Drawer>
			)
		}

		renderUI(<WithField />)

		const field = screen.getByRole('textbox', { name: 'Query' })

		await waitFor(() => expect(field).toHaveFocus())

		expect(landed).toBe(false)

		expect(focused).toEqual([field])
	})

	// The palette docks to the bottom edge of a phone and slides up. A press
	// opens it, and the search field takes the first focus, so iOS opens the
	// keyboard.
	it('focuses the search field of a command palette in the press that opens it', async () => {
		function Palette() {
			const [open, setOpen] = useState(false)

			return (
				<>
					<button type="button" onClick={() => setOpen(true)}>
						Search
					</button>
					<CommandPalette open={open} onOpenChange={setOpen}>
						<CommandPaletteItem>Georgia</CommandPaletteItem>
					</CommandPalette>
				</>
			)
		}

		renderUI(<Palette />)

		const trigger = screen.getByRole('button', { name: 'Search' })

		document.addEventListener('focusin', record)

		await userEvent.click(trigger)

		const input = getSlot(document.body, 'command-palette-input')

		await waitFor(() => expect(input).toHaveFocus())

		// The press focuses the trigger, and the field is next.
		expect(focused).toEqual([trigger, input])
	})

	// A non-modal panel leaves the focus alone. The arrival does not take a
	// focus that is on the page. Nor does it take a focus on the body: Safari
	// does not focus a button that a click presses, so the focus is on the
	// body after a click there.
	it.each([
		['on the page', true],
		['on the body', false],
	])('keeps a focus %s when a non-modal drawer lands', async (_, onPage) => {
		let landed = false

		let open: (() => void) | undefined

		function NonModal() {
			const ref = useRef<HTMLInputElement>(null)

			const [isOpen, setOpen] = useState(false)

			open = () => setOpen(true)

			return (
				<>
					<button type="button">Page</button>
					<Drawer open={isOpen} onOpenChange={setOpen}>
						<DrawerPanel
							aria-label="Peek"
							modal={false}
							initialFocus={ref}
							onOpenComplete={() => {
								landed = true
							}}
						>
							<DrawerTitle>Peek</DrawerTitle>
							<DrawerBody>
								<Input ref={ref} aria-label="Query" />
							</DrawerBody>
						</DrawerPanel>
					</Drawer>
				</>
			)
		}

		renderUI(<NonModal />)

		const page = screen.getByRole('button', { name: 'Page' })

		if (onPage) page.focus()

		const before = document.activeElement

		act(() => open?.())

		await waitFor(() => expect(landed).toBe(true))

		expect(document.activeElement).toBe(before)

		expect(screen.getByRole('textbox', { name: 'Query' })).not.toHaveFocus()
	})
})
