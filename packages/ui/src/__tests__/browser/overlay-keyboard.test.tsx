import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../components/dialog'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../components/drawer'
import { Input } from '../../components/input'
import { Overlay } from '../../primitives/overlay/overlay'
import { act, getSlot, renderUI, screen } from '../helpers'

/**
 * A modal overlay on a phone with the on-screen keyboard up.
 *
 * On iOS, the keyboard does not make the layout viewport smaller. Only the
 * visual viewport gets smaller, and the keyboard covers the bottom of the page.
 * A drawer on the bottom edge of a box fixed to the viewport went behind the
 * keyboard, and a touch on the backdrop panned the page under the overlay.
 *
 * The box follows only the keyboard of a field in it. The keyboard of the
 * address bar of iOS Chrome also makes the visual viewport smaller, and a
 * drawer that followed it changed height behind the address bar, then
 * stepped back to the full viewport.
 *
 * Chromium shows no keyboard, so each case sets the height of the visual
 * viewport and sends its `resize`.
 */

const KEYBOARD = 300

/**
 * Sets the height of the visual viewport and sends its `resize`. A height
 * `KEYBOARD` pixels under the window is the keyboard up.
 */
function setViewportHeight(height: number) {
	vi.spyOn(VisualViewport.prototype, 'height', 'get').mockReturnValue(height)

	act(() => {
		window.visualViewport?.dispatchEvent(new Event('resize'))
	})
}

/** Moves the focus to the field in the drawer, so the keyboard is for the drawer. */
function focusField() {
	act(() => {
		screen.getByRole('textbox', { name: 'Name' }).focus()
	})
}

function renderDrawer() {
	renderUI(
		<Drawer open onOpenChange={() => {}}>
			<DrawerPanel height="fit" aria-label="Edit">
				<DrawerTitle>Edit</DrawerTitle>
				<DrawerBody>
					<Input aria-label="Name" />
				</DrawerBody>
			</DrawerPanel>
		</Drawer>,
	)

	return getSlot(document.body, 'drawer')
}

describe('overlay with the on-screen keyboard', () => {
	it('keeps a drawer above the keyboard', () => {
		const panel = renderDrawer()

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight - KEYBOARD, 0)
	})

	// iOS Chrome gives a negative offset while it pans the page to the field.
	it('keeps a drawer above the keyboard while the visual viewport offset is negative', () => {
		const panel = renderDrawer()

		focusField()

		vi.spyOn(VisualViewport.prototype, 'offsetTop', 'get').mockReturnValue(-KEYBOARD)

		setViewportHeight(window.innerHeight - KEYBOARD)

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight - KEYBOARD, 0)
	})

	// The height of the window that the page reads and the box that the browser
	// lays out can disagree for a moment while the keyboard moves. The box takes
	// its height from the visual viewport alone, so it ends at the keyboard in
	// each order.
	it.each([
		['reads taller than the layout', KEYBOARD],
		['reads shorter than the layout', -KEYBOARD],
	])('keeps a drawer above the keyboard while the window %s', (_, lag) => {
		const panel = renderDrawer()

		focusField()

		const visual = window.innerHeight - KEYBOARD

		vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(window.innerHeight + lag)

		setViewportHeight(visual)

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(visual, 0)
	})

	it('keeps the backdrop over the full viewport, under the keyboard too', () => {
		renderDrawer()

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		const backdrop = getSlot(document.body, 'overlay-backdrop').getBoundingClientRect()

		expect(backdrop.top).toBeCloseTo(0, 0)

		expect(backdrop.bottom).toBeCloseTo(window.innerHeight, 0)
	})

	it('gives the full viewport back when the keyboard goes down', () => {
		const panel = renderDrawer()

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		setViewportHeight(window.innerHeight)

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)
	})

	// A floating panel holds its place as the keyboard goes down, so nothing on
	// the page follows the keyboard one or two frames late.
	it('keeps the box of a dialog at the keyboard when the keyboard goes down', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel align="top" aria-label="Search">
					<Input aria-label="Name" />
				</DialogPanel>
			</Dialog>,
		)

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		const box = getSlot(document.body, 'overlay')

		const fitted = box.getBoundingClientRect().height

		expect(fitted).toBeCloseTo(window.innerHeight - KEYBOARD, 0)

		setViewportHeight(window.innerHeight)

		expect(box.getBoundingClientRect().height).toBe(fitted)
	})

	// A desktop browser covers no part of the largest viewport, so the fit at
	// the focus holds nothing, and the box follows the window when the window
	// gets taller. The file keeps one window size, so the case makes the visual
	// viewport taller in its place.
	it('lets the box of a dialog grow with the window when no keyboard is up', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel align="top" aria-label="Search">
					<Input aria-label="Name" />
				</DialogPanel>
			</Dialog>,
		)

		focusField()

		setViewportHeight(window.innerHeight + KEYBOARD)

		expect(getSlot(document.body, 'overlay').getBoundingClientRect().height).toBeCloseTo(
			window.innerHeight + KEYBOARD,
			0,
		)
	})

	// The keyboard of the address bar, with the focus on a button in the drawer.
	it('keeps the full viewport for a keyboard that is not for a field in the box', () => {
		const panel = renderDrawer()

		const { height } = panel.getBoundingClientRect()

		setViewportHeight(window.innerHeight - KEYBOARD)

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)

		expect(panel.getBoundingClientRect().height).toBeCloseTo(height, 0)
	})

	// A tap on a button, such as Save, takes the focus from the field when the
	// press starts. If the box moved then, the button would move out from under
	// the finger, and the tap would not click it.
	it('keeps the box over the keyboard when the field loses the focus', () => {
		const panel = renderDrawer()

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		act(() => {
			screen.getByRole('textbox', { name: 'Name' }).blur()
		})

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight - KEYBOARD, 0)
	})

	it('closes on the first press of Close with the keyboard up', async ({ signal }) => {
		const onOpenChange = vi.fn()

		renderUI(
			<Drawer open onOpenChange={onOpenChange}>
				<DrawerPanel aria-label="Search">
					<DrawerBody>
						<Input aria-label="Name" />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		await userEvent.click(screen.getByRole('button', { name: 'Close' }))

		signal.throwIfAborted()

		expect(onOpenChange).toHaveBeenCalledWith(false)
	})

	it('stops following the visual viewport when the keyboard goes down', () => {
		const panel = renderDrawer()

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		act(() => {
			screen.getByRole('textbox', { name: 'Name' }).blur()
		})

		setViewportHeight(window.innerHeight)

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)

		// A later keyboard with no field in focus is not for the box.
		setViewportHeight(window.innerHeight - KEYBOARD)

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)
	})

	// A non-modal overlay leaves the page fields in reach. iOS keeps the keyboard
	// up when the focus moves to one of them, and the keyboard is then the page's.
	it('gives the full viewport back when a field on the page takes the keyboard', () => {
		renderUI(
			<>
				<Input aria-label="Page" />
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel modal={false} aria-label="Edit">
						<DrawerBody>
							<Input aria-label="Name" />
						</DrawerBody>
					</DrawerPanel>
				</Drawer>
			</>,
		)

		const panel = getSlot(document.body, 'drawer')

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		act(() => {
			screen.getByRole('textbox', { name: 'Page' }).focus()
		})

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)
	})

	it('gives the full viewport back when the browser takes the focus', () => {
		const panel = renderDrawer()

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)
	})

	// On iOS Chrome, the window gets smaller with the keyboard. It gets its height
	// back one frame at a time after the keyboard starts to go down. Chromium
	// does not change its window, so the case reads the height that the backdrop
	// asks for.
	it('keeps the backdrop at the largest viewport when the box gives the viewport back', () => {
		renderDrawer()

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		const backdrop = getSlot(document.body, 'overlay-backdrop')

		expect(backdrop.style.height).toBe('100lvh')

		expect(backdrop.getBoundingClientRect().top).toBeCloseTo(0, 0)
	})

	// The button of iOS Chrome that hides the keyboard takes the focus from the
	// page and leaves it on the field. The next tap would focus the field again.
	it('blurs the field when the page loses the focus with the keyboard up', () => {
		renderDrawer()

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'Name' }))
	})

	// A non-modal overlay paints no backdrop, but its backdrop is there all the
	// same, with the height of the largest viewport, so the hook reads the
	// keyboard from it.
	it('blurs the field of a non-modal drawer when the page loses the focus with the keyboard up', () => {
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel height="fit" modal={false} aria-label="Edit">
					<DrawerTitle>Edit</DrawerTitle>
					<DrawerBody>
						<Input aria-label="Name" />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		expect(document.activeElement).not.toBe(screen.getByRole('textbox', { name: 'Name' }))
	})

	// The page pans under the keyboard. A held box keeps its height, and its top
	// follows the visual viewport.
	it('moves the held box of a dialog with a pan of the page', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel align="top" aria-label="Search">
					<Input aria-label="Name" />
				</DialogPanel>
			</Dialog>,
		)

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		vi.spyOn(VisualViewport.prototype, 'offsetTop', 'get').mockReturnValue(40)

		act(() => {
			window.visualViewport?.dispatchEvent(new Event('scroll'))
		})

		const box = getSlot(document.body, 'overlay').getBoundingClientRect()

		expect(box.top).toBeCloseTo(40, 0)

		expect(box.height).toBeCloseTo(window.innerHeight - KEYBOARD, 0)
	})

	// A desktop browser has no on-screen keyboard. The field keeps the focus
	// when the reader goes to another window and back.
	it('keeps the focus on the field when the page loses the focus with no keyboard', () => {
		renderDrawer()

		focusField()

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }))
	})

	// A desktop window can get shorter after the field gets the focus. The largest
	// viewport gets shorter with it, so no keyboard is on screen.
	it('keeps the focus on the field when the page loses the focus after the window gets shorter', () => {
		renderDrawer()

		focusField()

		setViewportHeight(window.innerHeight + 100)

		setViewportHeight(window.innerHeight)

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }))
	})

	// A horizontal scrollbar of the page on a desktop is not in the visual
	// viewport. It covers no part of the page, so no keyboard is on screen.
	it('keeps the focus on the field when the page loses the focus over a horizontal scrollbar', () => {
		renderDrawer()

		focusField()

		const scrollbar = 17

		vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(
			window.innerHeight - scrollbar,
		)

		setViewportHeight(window.innerHeight - scrollbar)

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }))
	})

	// A pinch zoom makes the visual viewport smaller, but no keyboard is on screen.
	it('keeps the focus on the field when the page loses the focus in a pinch zoom', () => {
		renderDrawer()

		focusField()

		vi.spyOn(VisualViewport.prototype, 'scale', 'get').mockReturnValue(2)

		setViewportHeight(window.innerHeight / 2)

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Name' }))
	})

	// Only the layer of the focused field fits the keyboard. A Dialog that
	// opens from a Drawer is a layer of its own, so the Drawer under it keeps
	// its full box.
	it('fits only the dialog when its field takes the keyboard over a drawer', () => {
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel height="fit" aria-label="Edit">
					<DrawerBody>
						<Dialog open onOpenChange={() => {}}>
							<DialogPanel align="top" aria-label="Search">
								<Input aria-label="Name" />
							</DialogPanel>
						</Dialog>
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		const drawer = getSlot(document.body, 'drawer')

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		expect(drawer.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)

		const dialog = screen.getByRole('dialog', { name: 'Search' }).closest('[data-slot="overlay"]')

		expect(dialog?.getBoundingClientRect().height).toBeCloseTo(window.innerHeight - KEYBOARD, 0)
	})

	// iOS pans the visual viewport down the page while the keyboard is up. A
	// layer under the layer of the field keeps its height, and its top
	// follows the pan, so it does not move on the screen.
	it('keeps a drawer under a dialog in place on the screen in a pan', () => {
		renderUI(
			<>
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel height="fit" aria-label="Edit">
						<DrawerBody>Body</DrawerBody>
					</DrawerPanel>
				</Drawer>
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel align="top" aria-label="Search">
						<Input aria-label="Name" />
					</DialogPanel>
				</Dialog>
			</>,
		)

		const drawer = screen.getByRole('dialog', { name: 'Edit' }).closest('[data-slot="overlay"]')

		if (!drawer) throw new Error('no drawer overlay')

		const { height } = drawer.getBoundingClientRect()

		focusField()

		vi.spyOn(VisualViewport.prototype, 'offsetTop', 'get').mockReturnValue(40)

		setViewportHeight(window.innerHeight - KEYBOARD)

		const box = drawer.getBoundingClientRect()

		expect(box.top).toBeCloseTo(40, 0)

		expect(box.height).toBeCloseTo(height, 0)

		// The keyboard goes down, and the pan with it. The drawer gets its box back.
		vi.spyOn(VisualViewport.prototype, 'offsetTop', 'get').mockReturnValue(0)

		act(() => {
			screen.getByRole('textbox', { name: 'Name' }).blur()
		})

		setViewportHeight(window.innerHeight)

		expect(drawer.getBoundingClientRect().top).toBeCloseTo(0, 0)

		expect((drawer as HTMLElement).style.top).toBe('')
	})

	// On iOS Chrome, the window gets smaller with the keyboard, and a box with
	// `inset: 0` gets smaller with it. A layer under the layer of the field
	// keeps the height that it had before, as an inline height, so a drawer on
	// the bottom edge does not move up with the keyboard. Chromium does not
	// change its window, so the case reads the height that the box takes.
	it('keeps a layer under a dialog at the height that it had before the keyboard', () => {
		renderUI(
			<>
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel height="fit" aria-label="Edit">
						<DrawerBody>Body</DrawerBody>
					</DrawerPanel>
				</Drawer>
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel align="top" aria-label="Search">
						<Input aria-label="Name" />
					</DialogPanel>
				</Dialog>
			</>,
		)

		const drawer = screen.getByRole('dialog', { name: 'Edit' }).closest('[data-slot="overlay"]')

		if (!(drawer instanceof HTMLElement)) throw new Error('no drawer overlay')

		const { height } = drawer.getBoundingClientRect()

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		expect(drawer.style.height).toBe(`${height}px`)

		expect(drawer.style.bottom).toBe('auto')
	})

	// A layer can change its height after it opens, as in a turn of the phone.
	// The height to keep is the height when the keyboard comes up.
	it('keeps a layer under a dialog at its height when the keyboard comes up', () => {
		renderUI(
			<>
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel height="fit" aria-label="Edit">
						<DrawerBody>Body</DrawerBody>
					</DrawerPanel>
				</Drawer>
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel align="top" aria-label="Search">
						<Input aria-label="Name" />
					</DialogPanel>
				</Dialog>
			</>,
		)

		const drawer = screen.getByRole('dialog', { name: 'Edit' }).closest('[data-slot="overlay"]')

		if (!(drawer instanceof HTMLElement)) throw new Error('no drawer overlay')

		drawer.style.bottom = '100px'

		const { height } = drawer.getBoundingClientRect()

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		expect(drawer.style.height).toBe(`${height}px`)
	})

	// A desktop browser covers no part of the window, so a layer under the
	// layer of the field keeps no inline box, and it follows the window.
	it('gives a layer under a dialog no inline box with no keyboard on screen', () => {
		renderUI(
			<>
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel height="fit" aria-label="Edit">
						<DrawerBody>Body</DrawerBody>
					</DrawerPanel>
				</Drawer>
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel align="top" aria-label="Search">
						<Input aria-label="Name" />
					</DialogPanel>
				</Dialog>
			</>,
		)

		const drawer = screen.getByRole('dialog', { name: 'Edit' }).closest('[data-slot="overlay"]')

		if (!(drawer instanceof HTMLElement)) throw new Error('no drawer overlay')

		focusField()

		setViewportHeight(window.innerHeight)

		expect(drawer.style.height).toBe('')
	})

	// A layer that opens while the keyboard of another layer is up keeps the box
	// that it opens with.
	it('keeps the height of a dialog that opens over a drawer with the keyboard up', () => {
		const stack = (dialog: boolean) => (
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel height="fit" aria-label="Edit">
					<DrawerBody>
						<Input aria-label="Name" />
						<Dialog open={dialog} onOpenChange={() => {}}>
							<DialogPanel align="top" aria-label="Pick">
								Body
							</DialogPanel>
						</Dialog>
					</DrawerBody>
				</DrawerPanel>
			</Drawer>
		)

		const { rerender } = renderUI(stack(false))

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		rerender(stack(true))

		const dialog = screen.getByRole('dialog', { name: 'Pick' }).closest('[data-slot="overlay"]')

		expect(dialog?.getBoundingClientRect().height).toBeCloseTo(window.innerHeight, 0)
	})

	// A dialog holds only a fit of its own keyboard. Under the layer of the
	// field, it gets its box back when the keyboard goes down.
	it('gives a dialog under a drawer its box back when the keyboard goes down', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel align="top" aria-label="Pick">
					<Drawer open onOpenChange={() => {}}>
						<DrawerPanel height="fit" aria-label="Edit">
							<DrawerBody>
								<Input aria-label="Name" />
							</DrawerBody>
						</DrawerPanel>
					</Drawer>
				</DialogPanel>
			</Dialog>,
		)

		const dialog = screen.getByRole('dialog', { name: 'Pick' }).closest('[data-slot="overlay"]')

		if (!(dialog instanceof HTMLElement)) throw new Error('no dialog overlay')

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		act(() => {
			screen.getByRole('textbox', { name: 'Name' }).blur()
		})

		setViewportHeight(window.innerHeight)

		expect(dialog.style.height).toBe('')
	})

	// A modal overlay stops a touch pan of the page under it. A non-modal one
	// leaves the touch actions of the page.
	it.each([
		{ modal: true, touchAction: 'none' },
		{ modal: false, touchAction: 'auto' },
	])('sets touch-action $touchAction on an overlay with modal $modal', ({ modal, touchAction }) => {
		renderUI(
			<Overlay open modal={modal} onOpenChange={() => {}}>
				<span>content</span>
			</Overlay>,
		)

		expect(getComputedStyle(getSlot(document.body, 'overlay')).touchAction).toBe(touchAction)
	})
})
