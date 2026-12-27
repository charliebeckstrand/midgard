import type { ReactNode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogBody, DialogPanel, DialogTitle } from '../../components/dialog'
import { Drawer, DrawerBody, DrawerPanel, DrawerTitle } from '../../components/drawer'
import { Input } from '../../components/input'
import { Sheet, SheetBody, SheetPanel, SheetTitle } from '../../components/sheet'
import { Textarea } from '../../components/textarea'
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
})

/** The lines of a text that is taller than a phone screen. */
const LINES = Array.from({ length: 60 }, (_, index) => `Line ${index}`)

/** Puts the caret in `Line <line>` of the text area `Note`, and gives a reader of the top and the bottom of that line. */
function placeCaret(line: number) {
	const field = screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Note' })

	const caret = LINES.slice(0, line).join('\n').length + 2

	field.setSelectionRange(caret, caret)

	const { lineHeight, paddingTop } = getComputedStyle(field)

	const height = Number.parseFloat(lineHeight)

	return () => {
		const top =
			field.getBoundingClientRect().top +
			field.clientTop +
			Number.parseFloat(paddingTop) +
			line * height

		return { top, bottom: top + height }
	}
}

/** Asserts that the line that `read` gives is in the room that `body` shows. */
function expectLineShown(read: () => { top: number; bottom: number }, body: HTMLElement) {
	const room = body.getBoundingClientRect()

	const line = read()

	expect(line.top).toBeGreaterThanOrEqual(room.top - 0.5)

	expect(line.bottom).toBeLessThanOrEqual(room.bottom + 0.5)
}

describe('the caret of a text taller than the panel as the on-screen keyboard goes up', () => {
	/** A drawer with the text area `Note`. Gives its body. */
	function renderNote() {
		renderUI(
			<Drawer open onOpenChange={() => {}}>
				<DrawerPanel height="fit" aria-label="Edit">
					<DrawerBody>
						<Input aria-label="Name" />
						<Textarea aria-label="Note" resize="auto" defaultValue={LINES.join('\n')} />
					</DrawerBody>
				</DrawerPanel>
			</Drawer>,
		)

		return getSlot(document.body, 'drawer-body')
	}

	it.each([25, 59])('scrolls the body to line %i, which the keyboard covers', async (line) => {
		const body = renderNote()

		const read = placeCaret(line)

		focusField('Note')

		keyboardUp()

		await waitFor(() => expectLineShown(read, body))
	})

	it('holds the body for a caret that stays in view', async () => {
		const body = renderNote()

		body.scrollTop = 100

		placeCaret(10)

		focusField('Note')

		keyboardUp()

		await pause(GLIDE)

		expect(body.scrollTop).toBe(100)
	})

	// Each scroller is taller than the room that the next one shows.
	it('shows the caret through a scroller that is taller than the body', async () => {
		const { body } = renderDialog(
			<div data-testid="scroller" style={{ height: window.innerHeight, overflowY: 'auto' }}>
				<Textarea aria-label="Note" resize="auto" defaultValue={LINES.join('\n')} />
			</div>,
		)

		const read = placeCaret(59)

		focusField('Note')

		// The browser can scroll to the caret when it moves. The reader then scrolls away.
		const scroller = screen.getByTestId('scroller')

		scroller.scrollTop = 0

		keyboardUp()

		await waitFor(() => {
			expectLineShown(read, scroller)

			expectLineShown(read, body)
		})
	})

	it('scrolls the body to the caret of editable content', async () => {
		const { body } = renderDialog(
			// biome-ignore lint/a11y/useSemanticElements: the test needs editable content, not a text area
			<div
				role="textbox"
				aria-label="Low"
				tabIndex={0}
				contentEditable
				suppressContentEditableWarning
			>
				{LINES.map((line) => (
					<p key={line}>{line}</p>
				))}
			</div>,
		)

		focusField('Low')

		const target = screen.getByText('Line 40')

		getSelection()?.collapse(target.firstChild, 3)

		keyboardUp()

		await waitFor(() => expectLineShown(() => target.getBoundingClientRect(), body))
	})
})
