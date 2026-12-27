import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dialog, DialogPanel } from '../../components/dialog'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../components/drawer'
import { Input } from '../../components/input'
import { Overlay } from '../../primitives/overlay/overlay'
import { act, attach, getSlot, renderUI, screen, waitFor } from '../helpers'
import { budget, pause } from './helpers/wall-clock'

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

	// The box of an overlay in a container is the container, not the viewport.
	it('leaves the box of a drawer in a container to the container', () => {
		const container = document.createElement('div')

		container.style.cssText = 'position: relative; height: 400px'

		attach(container)

		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel container={container} aria-label="Edit">
					<DrawerBody>
						<Input aria-label="Name" />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		expect(getSlot(container, 'overlay').getBoundingClientRect().height).toBeCloseTo(400, 0)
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

	// A floating panel travels back, so its box does not step to the edge of the
	// keyboard. The step would show one or two frames late on iOS Chrome.
	it('does not step the box of a dialog to the full viewport when the keyboard goes down', () => {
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

	// The dialog gave no room back, so a tall panel stayed cut off at the place
	// of the keyboard until it closed.
	it.each(['auto', 'fit'] as const)(
		'gives the full box back to a dialog with height %s when the keyboard goes down',
		async (height) => {
			renderUI(
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel height={height} aria-label="Search">
						<Input aria-label="Name" />
						<div style={{ height: 2000 }} />
					</DialogPanel>
				</Dialog>,
			)

			const box = getSlot(document.body, 'overlay')

			const panel = getSlot(document.body, 'dialog')

			const rest = panel.getBoundingClientRect()

			focusField()

			setViewportHeight(window.innerHeight - KEYBOARD)

			expect(panel.getBoundingClientRect().bottom).toBeLessThanOrEqual(
				window.innerHeight - KEYBOARD,
			)

			act(() => {
				screen.getByRole('textbox', { name: 'Name' }).blur()
			})

			setViewportHeight(window.innerHeight)

			await waitFor(() => expect(box.style.height).toBe(''), { timeout: budget(3000) })

			await waitFor(
				() => {
					expect(panel.getBoundingClientRect().top).toBeCloseTo(rest.top, 0)

					expect(panel.getBoundingClientRect().height).toBeCloseTo(rest.height, 0)
				},
				{ timeout: budget(3000) },
			)
		},
	)

	// The keyboard of the address bar replaces the keyboard of the field, so the
	// visual viewport does not get taller.
	it.each([
		['as tall', KEYBOARD],
		['taller', KEYBOARD + 100],
	])('keeps the box of a dialog while another keyboard, %s, covers the page', async (_, other) => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Search">
					<Input aria-label="Name" />
				</DialogPanel>
			</Dialog>,
		)

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		setViewportHeight(window.innerHeight - other)

		await pause(300)

		expect(getSlot(document.body, 'overlay').getBoundingClientRect().height).toBeCloseTo(
			window.innerHeight - KEYBOARD,
			0,
		)
	})

	it('gives the full box back to a dialog when the phone turns with the keyboard down', () => {
		renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel align="top" aria-label="Search">
					<Input aria-label="Name" />
				</DialogPanel>
			</Dialog>,
		)

		focusField()

		setViewportHeight(window.innerHeight - KEYBOARD)

		vi.spyOn(VisualViewport.prototype, 'width', 'get').mockReturnValue(window.innerWidth + 200)

		setViewportHeight(window.innerHeight)

		expect(getSlot(document.body, 'overlay').getBoundingClientRect().height).toBeCloseTo(
			window.innerHeight,
			0,
		)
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

	describe('in a pinch zoom', () => {
		/** Zooms the page to `scale`, with a keyboard of the height `keyboard`. */
		function zoom(scale: number, keyboard: number) {
			vi.spyOn(VisualViewport.prototype, 'scale', 'get').mockReturnValue(scale)

			vi.spyOn(VisualViewport.prototype, 'width', 'get').mockReturnValue(window.innerWidth / scale)

			setViewportHeight((window.innerHeight - keyboard) / scale)
		}

		it('keeps a drawer above the keyboard, and gives the room back when the keyboard goes down', () => {
			const panel = renderDrawer()

			focusField()

			setViewportHeight(window.innerHeight - KEYBOARD)

			zoom(1.2, KEYBOARD)

			expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight - KEYBOARD, 0)

			zoom(1.2, 0)

			expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)
		})

		// The browser pans to the field in a zoom. A shorter box would hide the field.
		it.each([
			['before', false],
			['after', true],
		])(
			'keeps the full box for a keyboard that goes up when the zoom comes %s the focus',
			(_, first) => {
				const panel = renderDrawer()

				if (first) focusField()

				zoom(2, 0)

				if (!first) focusField()

				zoom(2, KEYBOARD)

				expect(panel.getBoundingClientRect().bottom).toBeCloseTo(window.innerHeight, 0)
			},
		)

		// A desktop browser covers nothing, so the box is the window.
		it('gives the box of a drawer back to the window with no keyboard', () => {
			renderDrawer()

			focusField()

			zoom(2, 0)

			expect(getSlot(document.body, 'overlay').style.height).toBe('')
		})

		it('does not make the held box of a dialog shorter', () => {
			renderUI(
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel align="top" aria-label="Search">
						<Input aria-label="Name" />
					</DialogPanel>
				</Dialog>,
			)

			focusField()

			setViewportHeight(window.innerHeight - KEYBOARD)

			zoom(2, KEYBOARD + 100)

			expect(getSlot(document.body, 'overlay').getBoundingClientRect().height).toBeCloseTo(
				window.innerHeight - KEYBOARD,
				0,
			)
		})

		it('gives the full box back to a drawer when the phone turns', () => {
			renderDrawer()

			focusField()

			setViewportHeight(window.innerHeight - KEYBOARD)

			zoom(2, KEYBOARD)

			vi.spyOn(VisualViewport.prototype, 'width', 'get').mockReturnValue(window.innerWidth)

			setViewportHeight(window.innerHeight / 4)

			expect(getSlot(document.body, 'overlay').style.height).toBe('')
		})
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
	// layer under the layer of the field keeps its full box, and its top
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

		// On iOS Chrome, the window gets as short as the visual viewport.
		const { innerHeight } = window

		const windowHeight = vi
			.spyOn(window, 'innerHeight', 'get')
			.mockReturnValue(innerHeight - KEYBOARD)

		act(() => {
			window.visualViewport?.dispatchEvent(new Event('resize'))
		})

		expect(drawer.getBoundingClientRect().top).toBeCloseTo(40, 0)

		// The browser takes the focus first, and the page is still panned then.
		act(() => {
			window.dispatchEvent(new FocusEvent('blur'))
		})

		expect(drawer.getBoundingClientRect().top).toBeCloseTo(40, 0)

		windowHeight.mockRestore()

		// The keyboard goes down, and the pan with it. The drawer gets its box back.
		vi.spyOn(VisualViewport.prototype, 'offsetTop', 'get').mockReturnValue(0)

		setViewportHeight(window.innerHeight)

		expect(drawer.getBoundingClientRect().top).toBeCloseTo(0, 0)

		expect((drawer as HTMLElement).style.top).toBe('')
	})

	it('gives a new drawer its full box while the page of a closed dialog is still panned', () => {
		const { unmount } = renderUI(
			<Dialog open onOpenChange={() => {}}>
				<DialogPanel aria-label="Search">
					<Input aria-label="Name" />
				</DialogPanel>
			</Dialog>,
		)

		focusField()

		vi.spyOn(VisualViewport.prototype, 'offsetTop', 'get').mockReturnValue(40)

		setViewportHeight(window.innerHeight - KEYBOARD)

		expect(getSlot(document.body, 'overlay').style.top).toBe('40px')

		unmount()

		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Edit">Body</DrawerPanel>
			</Drawer>,
		)

		expect(getSlot(document.body, 'overlay').style.top).toBe('')
	})

	// iOS pans the page to the center of a field that a tap focuses, unless the focus
	// has `preventScroll`. Chromium has no such pan, so the cases read the focus calls.
	describe('a tap on a field on iOS', () => {
		/** Presses the field `Name`, and gives the options of each focus call on it. */
		async function pressField(): Promise<(FocusOptions | undefined)[]> {
			const field = screen.getByRole('textbox', { name: 'Name' })

			const focus = vi.spyOn(field, 'focus')

			await userEvent.click(field, { position: { x: 40, y: 10 } })

			return focus.mock.calls.map(([options]) => options)
		}

		it('focuses a field of a dialog with no pan, before and after the browser does', async ({
			signal,
		}) => {
			vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone')

			renderUI(
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel aria-label="Search">
						<Input aria-label="Name" defaultValue="A county with a long name" />
					</DialogPanel>
				</Dialog>,
			)

			const calls = await pressField()

			signal.throwIfAborted()

			expect(calls).toEqual([
				expect.objectContaining({ preventScroll: true }),
				expect.objectContaining({ preventScroll: true }),
			])

			const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' })

			expect(field).toHaveFocus()

			// The press still puts the caret in the text.
			expect(field.selectionStart).toBeGreaterThan(0)

			expect(field.selectionStart).toBeLessThan(field.value.length)
		})

		it('leaves the focus to the browser on a platform other than iOS', async ({ signal }) => {
			vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Linux armv81')

			renderUI(
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel aria-label="Search">
						<Input aria-label="Name" />
					</DialogPanel>
				</Dialog>,
			)

			const calls = await pressField()

			signal.throwIfAborted()

			expect(calls).toEqual([])
		})

		it('leaves the pan to the browser in a pinch zoom', async ({ signal }) => {
			vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone')

			vi.spyOn(VisualViewport.prototype, 'scale', 'get').mockReturnValue(2)

			renderDrawer()

			const calls = await pressField()

			signal.throwIfAborted()

			expect(calls).toEqual([])
		})

		it('leaves a field on the page to the browser', async ({ signal }) => {
			vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone')

			renderUI(
				<>
					<div style={{ position: 'relative', zIndex: 1000 }}>
						<Input aria-label="Name" />
					</div>
					<Drawer open onOpenChange={() => {}}>
						<DrawerPanel modal={false} aria-label="Edit">
							Body
						</DrawerPanel>
					</Drawer>
				</>,
			)

			const calls = await pressField()

			signal.throwIfAborted()

			expect(calls).toEqual([])
		})

		it('does not focus a field whose press the app stops', async ({ signal }) => {
			vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone')

			renderUI(
				<Dialog open onOpenChange={() => {}}>
					<DialogPanel aria-label="Search">
						<Input aria-label="Name" onMouseDown={(event) => event.preventDefault()} />
					</DialogPanel>
				</Dialog>,
			)

			const calls = await pressField()

			signal.throwIfAborted()

			expect(calls).toEqual([])
		})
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
