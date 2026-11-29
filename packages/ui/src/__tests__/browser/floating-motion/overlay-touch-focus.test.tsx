import { type ReactNode, useRef, useState } from 'react'
import { beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest'
import { commands, userEvent } from 'vitest/browser'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../../components/drawer'
import { Input } from '../../../components/input'
import { act, frames, renderUI, screen, waitFor } from '../../helpers'
import { budget } from '../helpers/wall-clock'

/**
 * After a touch, a modal overlay moves the focus to its panel when the panel
 * arrives, not at the open.
 *
 * At the start of its slide, the panel is outside the view. iOS scrolls the
 * nearest scroll container to show a focused element that is outside the
 * view, also with `preventScroll`. For an overlay in a container on a page
 * that scrolls, the page then moved. Chromium does not show the scroll, so a
 * case reads the order of the focus and the arrival.
 *
 * The real engine and real Motion are necessary. The instant Motion mock does
 * not animate a mount, so a panel there never arrives.
 */

let focus: MockInstance<HTMLElement['focus']>

beforeEach(() => {
	focus = vi.spyOn(HTMLElement.prototype, 'focus')
})

/** The options of each call to `focus` on `element`. */
function focusCalls(element: HTMLElement) {
	return focus.mock.contexts.flatMap((context, index) =>
		context === element ? [focus.mock.calls[index]?.[0]] : [],
	)
}

function expectNoScroll(element: HTMLElement) {
	const calls = focusCalls(element)

	expect(calls.length).toBeGreaterThan(0)

	for (const options of calls) expect(options).toMatchObject({ preventScroll: true })
}

/** A press of a finger on the page, as before the tap that opens an overlay. */
function touch() {
	document.body.dispatchEvent(
		new PointerEvent('pointerdown', { pointerType: 'touch', isPrimary: true, bubbles: true }),
	)
}

/** Opens a Drawer after a touch and returns its panel. */
function openAfterTouch(panel: (open: () => void) => ReactNode) {
	let open: () => void = () => {}

	function Harness() {
		const [isOpen, setOpen] = useState(false)

		open = () => setOpen(true)

		return (
			<Drawer open={isOpen} onOpenChange={setOpen}>
				{panel(open)}
			</Drawer>
		)
	}

	renderUI(<Harness />)

	touch()

	act(open)

	return screen.getByRole('dialog')
}

describe('overlay focus after a touch (real Motion)', () => {
	it('focuses the panel and not its field when the panel arrives', async () => {
		let callsAtArrival: number | undefined

		const panel = openAfterTouch(() => (
			<DrawerPanel
				aria-label="Edit"
				onOpenComplete={() => {
					callsAtArrival = focusCalls(screen.getByRole('dialog')).length
				}}
			>
				<DrawerTitle>Edit</DrawerTitle>
				<DrawerBody>
					<Input aria-label="Name" />
				</DrawerBody>
			</DrawerPanel>
		))

		await waitFor(() => expect(panel).toHaveFocus(), { timeout: budget(3000) })

		expect(callsAtArrival).toBe(0)

		expect(screen.getByRole('textbox', { name: 'Name' })).not.toHaveFocus()

		expectNoScroll(panel)
	})

	it('draws no focus outline on the panel that a touch focuses after a field', async () => {
		let open: () => void = () => {}

		function Harness() {
			const [isOpen, setOpen] = useState(false)

			open = () => setOpen(true)

			return (
				<>
					<Input aria-label="Page field" />
					<Drawer open={isOpen} onOpenChange={setOpen}>
						<DrawerPanel aria-label="Edit">
							<DrawerTitle>Edit</DrawerTitle>
						</DrawerPanel>
					</Drawer>
				</>
			)
		}

		renderUI(<Harness />)

		// Chromium shows the focus of a script on an element that is not a field
		// only when the last focus from a person did not come from the mouse. The
		// files of a page share that state, so a click in an earlier file made the
		// panel not match. A key press sets the state, and the touch after it still
		// opens the drawer as a touch.
		await userEvent.keyboard('{Shift}')

		// A tap on iOS does not move the focus out of the field, so the field still
		// has it when the drawer opens.
		screen.getByRole('textbox', { name: 'Page field' }).focus()

		touch()

		act(open)

		const panel = screen.getByRole('dialog', { name: 'Edit' })

		await waitFor(() => expect(panel).toHaveFocus(), { timeout: budget(3000) })

		// A script focus after a field matches `:focus-visible`, but the focus
		// after a touch asks for no ring (`focusFromInput`).
		expect(panel.matches(':focus-visible')).toBe(false)

		expect(getComputedStyle(panel).outlineStyle).toBe('none')
	})

	it('focuses the initialFocus after a touch when the panel arrives', async () => {
		let callsAtArrival: number | undefined

		function Panel() {
			const ref = useRef<HTMLInputElement>(null)

			return (
				<DrawerPanel
					aria-label="Search"
					initialFocus={ref}
					onOpenComplete={() => {
						callsAtArrival = ref.current ? focusCalls(ref.current).length : undefined
					}}
				>
					<DrawerTitle>Search</DrawerTitle>
					<DrawerBody>
						<Input ref={ref} aria-label="Query" />
					</DrawerBody>
				</DrawerPanel>
			)
		}

		openAfterTouch(() => <Panel />)

		const field = screen.getByRole('textbox', { name: 'Query' })

		await waitFor(() => expect(field).toHaveFocus(), { timeout: budget(3000) })

		expect(callsAtArrival).toBe(0)

		expectNoScroll(field)
	})

	it('keeps the focus on the panel on the second tap of a double tap', async () => {
		function Harness() {
			const [open, setOpen] = useState(false)

			return (
				<>
					<button
						type="button"
						data-testid="opener"
						className="h-dvh w-full"
						onPointerUp={() => setOpen(true)}
					>
						Open
					</button>

					<Drawer open={open} onOpenChange={setOpen}>
						<DrawerPanel aria-label="Panel">
							<input aria-label="Name" />
						</DrawerPanel>
					</Drawer>
				</>
			)
		}

		renderUI(<Harness />)

		// The run of a double tap reads the time of each event (`timeStamp`). The
		// case waits for the arrival between the two taps, so each event takes the
		// time of the first press, and the two taps fall in one run.
		const at = performance.now()

		vi.spyOn(Event.prototype, 'timeStamp', 'get').mockReturnValue(at)

		// A real tap, because the default action of its `mousedown` moves the focus.
		await commands.tapPointer('[data-testid="opener"]')

		const panel = await screen.findByRole('dialog')

		await waitFor(() => expect(panel).toHaveFocus(), { timeout: budget(3000) })

		await commands.tapPointer('[data-testid="opener"]')

		await frames(2)

		expect(screen.queryByRole('dialog')).not.toBeNull()

		expect(panel).toHaveFocus()
	})
})
