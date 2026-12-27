import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Dialog, DialogBody, DialogPanel, DialogTitle } from '../../components/dialog'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../components/drawer'
import { Input } from '../../components/input'
import { Sheet, SheetBody, SheetPanel, SheetTitle } from '../../components/sheet'
import { Textarea } from '../../components/textarea'
import { getScroller } from '../../utilities/get-scroller'
import { act, getSlot, renderUI, screen, waitFor } from '../helpers'
import { pause } from './helpers/wall-clock'

/**
 * The body of a panel scrolls to the focused field when the on-screen keyboard takes
 * the room that shows it. The panel does not move for it, and a field in view stays.
 *
 * Chromium shows no keyboard, so each case sets the height of the visual viewport and
 * sends its `resize`. The focus has `preventScroll`, as a tap on a field has on iOS.
 */

const KEYBOARD = 300

/** The reach of a focus ring past its control. The body keeps it clear. */
const RING = 4

/** The time, in milliseconds, in which a glide of the body shows. */
const GLIDE = 300

/** Sets the height of the visual viewport, and sends its `resize`. */
function setViewportHeight(height: number) {
	vi.spyOn(VisualViewport.prototype, 'height', 'get').mockReturnValue(height)

	act(() => {
		window.visualViewport?.dispatchEvent(new Event('resize'))
	})
}

function getField(name: string) {
	return screen.getByRole('textbox', { name })
}

function focusField(name: string) {
	act(() => getField(name).focus({ preventScroll: true }))
}

function keyboardUp() {
	setViewportHeight(window.innerHeight - KEYBOARD)
}

/** Asserts that `element` is in the room that `body` shows, with room for its focus ring. */
function expectShown(element: HTMLElement, body: HTMLElement) {
	const box = element.getBoundingClientRect()

	const room = body.getBoundingClientRect()

	// Half a pixel is layout rounding.
	expect(box.top - RING).toBeGreaterThanOrEqual(room.top - 0.5)

	expect(box.bottom + RING).toBeLessThanOrEqual(room.bottom + 0.5)
}

/** A form that is taller than the screen: `First` at its top, `Low` near the foot of the screen. */
function LongForm({ children }: { children?: ReactNode }) {
	return (
		<>
			<Input aria-label="First" />
			<div style={{ height: window.innerHeight - KEYBOARD }} />
			{children ?? <Input aria-label="Low" />}
			<div style={{ height: window.innerHeight }} />
		</>
	)
}

/** A full-height Dialog with a long form. Gives its panel and its body. */
function renderDialog(children?: ReactNode) {
	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel>
				<DialogTitle>Edit</DialogTitle>
				<DialogBody>
					<LongForm>{children}</LongForm>
				</DialogBody>
			</DialogPanel>
		</Dialog>,
	)

	return {
		panel: getSlot(document.body, 'dialog'),
		body: getSlot(document.body, 'dialog-body'),
	}
}

describe('the focused field as the on-screen keyboard goes up', () => {
	it.each([
		[
			'dialog',
			<Dialog key="dialog" open onOpenChange={() => {}}>
				<DialogPanel>
					<DialogTitle>Edit</DialogTitle>
					<DialogBody>
						<LongForm />
					</DialogBody>
				</DialogPanel>
			</Dialog>,
		],
		[
			'drawer',
			<Drawer key="drawer" open onOpenChange={() => {}}>
				<DrawerPanel>
					<DrawerTitle>Edit</DrawerTitle>
					<DrawerBody>
						<LongForm />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		],
		[
			'sheet',
			<Sheet key="sheet" open onOpenChange={() => {}}>
				<SheetPanel>
					<SheetTitle>Edit</SheetTitle>
					<SheetBody>
						<LongForm />
					</SheetBody>
				</SheetPanel>
			</Sheet>,
		],
	])('scrolls the body of a %s to a field that the keyboard covers', async (slot, element) => {
		renderUI(element)

		const body = getSlot(document.body, `${slot}-body`)

		focusField('Low')

		// The focus alone scrolls nothing.
		expect(body.scrollTop).toBe(0)

		keyboardUp()

		await waitFor(() => expectShown(getField('Low'), body))
	})

	it('holds a full-height dialog and its body for a field that stays in view', async () => {
		const { panel, body } = renderDialog()

		const { top } = panel.getBoundingClientRect()

		const field = getField('First').getBoundingClientRect().top

		focusField('First')

		keyboardUp()

		await pause(GLIDE)

		expect(body.scrollTop).toBe(0)

		expect(panel.getBoundingClientRect().top).toBe(top)

		expect(getField('First').getBoundingClientRect().top).toBe(field)
	})

	it('holds the top edge of a full-height dialog while its body scrolls', async () => {
		const { panel, body } = renderDialog()

		const { top } = panel.getBoundingClientRect()

		focusField('Low')

		keyboardUp()

		await waitFor(() => expectShown(getField('Low'), body))

		expect(panel.getBoundingClientRect().top).toBe(top)
	})

	it('leaves the body where the reader scrolls it, with the keyboard up and as it goes down', async ({
		signal,
	}) => {
		const { body } = renderDialog()

		focusField('Low')

		keyboardUp()

		await waitFor(() => expectShown(getField('Low'), body))

		body.scrollTop = 0

		// A pan of the page changes no height.
		act(() => {
			window.visualViewport?.dispatchEvent(new Event('scroll'))
		})

		await pause(GLIDE)

		signal.throwIfAborted()

		expect(body.scrollTop).toBe(0)

		setViewportHeight(window.innerHeight)

		await pause(GLIDE)

		expect(body.scrollTop).toBe(0)
	})

	// The keyboard gets shorter when, for example, it hides its row of suggestions.
	it('leaves the body where the reader scrolls it as the keyboard gets shorter', async ({
		signal,
	}) => {
		// The box of a drawer takes the room in one step. The travel of a dialog would
		// stop a glide of the body, and so hide it.
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel aria-label="Edit">
					<DrawerBody>
						<LongForm />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		const body = getSlot(document.body, 'drawer-body')

		focusField('Low')

		keyboardUp()

		await waitFor(() => expectShown(getField('Low'), body))

		signal.throwIfAborted()

		body.scrollTop = 0

		setViewportHeight(window.innerHeight - KEYBOARD + 40)

		await pause(GLIDE)

		expect(body.scrollTop).toBe(0)
	})

	// The keyboard is then for the address bar, or for no field.
	it('scrolls to no field when a button has the focus', async () => {
		const { body } = renderDialog(
			<>
				<Input aria-label="Low" />
				<button type="button">Pick</button>
			</>,
		)

		focusField('First')

		act(() => screen.getByRole('button', { name: 'Pick' }).focus({ preventScroll: true }))

		keyboardUp()

		await pause(GLIDE)

		expect(body.scrollTop).toBe(0)
	})

	// A desktop window that gets shorter covers no part of the largest viewport.
	it('leaves the body as a desktop window gets shorter', async () => {
		const { body } = renderDialog()

		setViewportHeight(window.innerHeight + 100)

		focusField('Low')

		body.scrollTop = body.scrollHeight

		setViewportHeight(window.innerHeight)

		await pause(GLIDE)

		expect(getField('Low').getBoundingClientRect().bottom).toBeLessThan(
			body.getBoundingClientRect().top,
		)
	})

	it('scrolls past a box that clips, such as a card', async () => {
		const { body } = renderDialog(
			<div style={{ overflow: 'hidden' }}>
				<Input aria-label="Low" />
			</div>,
		)

		focusField('Low')

		keyboardUp()

		await waitFor(() => expectShown(getField('Low'), body))
	})

	// The scroller is taller than the room over the keyboard, so to show its top would
	// leave the field out of view.
	it('scrolls the body to a field near the foot of a tall scroller', async () => {
		const { body } = renderDialog(
			<div style={{ height: window.innerHeight, overflowY: 'auto' }}>
				<div style={{ height: window.innerHeight - 100 }} />
				<Input aria-label="Low" />
				<div style={{ height: 200 }} />
			</div>,
		)

		focusField('Low')

		keyboardUp()

		await waitFor(() => expectShown(getField('Low'), body))
	})

	// The field is taller than its own scroller, so the body shows that scroller.
	it('scrolls the body to the scroller of a long text', async () => {
		const { body } = renderDialog(
			<div data-testid="scroller" style={{ height: 80, overflowY: 'auto' }}>
				<textarea aria-label="Low" style={{ display: 'block', height: 400 }} />
			</div>,
		)

		focusField('Low')

		keyboardUp()

		await waitFor(() => expectShown(screen.getByTestId('scroller'), body))
	})

	// iOS puts the caret at the finger, and the text is too tall to show in full.
	describe('a tap in a text that is taller than the body', () => {
		const LINES = Array.from({ length: 24 }, (_, index) => `Line ${index}`).join('\n')

		/** Presses the field `Note` at `top` from its top edge, as a tap on iOS. Gives the place of the press now. */
		async function pressNote(top: number) {
			const field = getField('Note')

			await userEvent.click(field, { position: { x: 40, y: top } })

			return () => field.getBoundingClientRect().top + top
		}

		/** A drawer with a long note. Gives its body and the lowest place of the note that shows. */
		function renderNote(note: ReactNode) {
			vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone')

			renderUI(
				<Drawer open onOpenChange={() => {}}>
					<DrawerPanel height="full" aria-label="Edit">
						<DrawerBody>
							{note}
							<div style={{ height: window.innerHeight }} />
						</DrawerBody>
					</DrawerPanel>
				</Drawer>,
			)

			const body = getSlot(document.body, 'drawer-body')

			return { body, low: window.innerHeight - KEYBOARD / 2 }
		}

		it.for<[string, (note: ReactNode) => ReactNode]>([
			['in the body', (note) => note],
			[
				'in a scroller that is taller than the room',
				(note) => (
					<div style={{ height: window.innerHeight - 100, overflowY: 'auto' }}>
						{note}
						<div style={{ height: window.innerHeight }} />
					</div>
				),
			],
		])('shows the pressed line of a note %s', async ([, wrap], { signal }) => {
			const { body, low } = renderNote(
				wrap(<Textarea aria-label="Note" rows={80} defaultValue={LINES} />),
			)

			// The reader is far down in the text, so its top is far from the top of its scroller.
			const scroller = getScroller(getField('Note').parentElement, { overflowing: true })

			if (!scroller) throw new Error('no scroller')

			scroller.scrollTop = window.innerHeight - KEYBOARD

			const place = await pressNote(low - getField('Note').getBoundingClientRect().top)

			signal.throwIfAborted()

			expect(place()).toBeCloseTo(low, 0)

			keyboardUp()

			// The full line shows, not only the point of the press.
			await waitFor(() => expect(place() + 12).toBeLessThan(body.getBoundingClientRect().bottom))

			// A glide that goes too far passes the line first.
			await pause(GLIDE)

			expect(place() - 12).toBeGreaterThan(body.getBoundingClientRect().top)
		})

		it('leaves the body for a pressed line that stays in view', async ({ signal }) => {
			const { body } = renderNote(<Textarea aria-label="Note" rows={40} defaultValue={LINES} />)

			await pressNote(60)

			signal.throwIfAborted()

			keyboardUp()

			await pause(GLIDE)

			expect(body.scrollTop).toBe(0)
		})

		/** Presses the note low in the drawer, and gives the body with its scroll at the top. */
		async function pressLow(signal: AbortSignal) {
			const { body, low } = renderNote(
				<Textarea aria-label="Note" rows={80} defaultValue={LINES} />,
			)

			await pressNote(low - getField('Note').getBoundingClientRect().top)

			signal.throwIfAborted()

			return body
		}

		/** Scrolls `body` to its top, runs `shorten`, and asserts that the body stays there. */
		async function expectStays(body: HTMLElement, shorten: () => void) {
			body.scrollTo({ top: 0, behavior: 'instant' })

			shorten()

			await pause(GLIDE)

			expect(body.scrollTop).toBe(0)
		}

		// iOS can report each frame of the keyboard, and the first one can cover nothing.
		it('shows the pressed line when the keyboard goes up in steps', async ({ signal }) => {
			const body = await pressLow(signal)

			setViewportHeight(window.innerHeight - 10)

			expect(body.scrollTop).toBe(0)

			keyboardUp()

			await waitFor(() => expect(body.scrollTop).toBeGreaterThan(0))
		})

		it('leaves the body for a taller keyboard after the caret moves', async ({ signal }) => {
			const body = await pressLow(signal)

			keyboardUp()

			await pause(GLIDE)

			await userEvent.keyboard('{ArrowUp}')

			signal.throwIfAborted()

			await expectStays(body, () => setViewportHeight(window.innerHeight - KEYBOARD - 40))
		})

		// The press opens no keyboard, so the caret can move before the next reveal.
		it('leaves the body for a taller keyboard after a press with the keyboard up', async ({
			signal,
		}) => {
			const { body, low } = renderNote(
				<Textarea aria-label="Note" rows={80} defaultValue={LINES} />,
			)

			focusField('Note')

			keyboardUp()

			await pressNote(low - KEYBOARD / 2 - 60 - getField('Note').getBoundingClientRect().top)

			signal.throwIfAborted()

			body.scrollTop = 0

			await expectStays(body, () => setViewportHeight(window.innerHeight - 2 * KEYBOARD))
		})

		it('leaves the body when the phone turns after the press', async ({ signal }) => {
			const body = await pressLow(signal)

			await expectStays(body, () => {
				vi.spyOn(VisualViewport.prototype, 'width', 'get').mockReturnValue(window.innerWidth + 200)

				keyboardUp()
			})
		})

		it('ends the press at a press in a pinch zoom', async ({ signal }) => {
			const body = await pressLow(signal)

			const scale = vi.spyOn(VisualViewport.prototype, 'scale', 'get').mockReturnValue(2)

			await pressNote(60)

			signal.throwIfAborted()

			scale.mockRestore()

			await expectStays(body, keyboardUp)
		})
	})
})
