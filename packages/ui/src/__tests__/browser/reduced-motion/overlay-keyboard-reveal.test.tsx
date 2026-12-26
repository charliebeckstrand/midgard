import { expect, it, vi } from 'vitest'
import { Dialog, DialogBody, DialogPanel } from '../../../components/dialog'
import { Input } from '../../../components/input'
import { act, getSlot, renderUI, screen } from '../../helpers'

/**
 * Under reduced motion, the body of a dialog goes in one step to the field that the
 * on-screen keyboard covers.
 * Chromium shows no keyboard, so the case sets the height of the visual viewport and
 * sends its `resize`. The half with full motion is
 * `motion/overlay-keyboard-reveal.test.tsx`.
 */

const KEYBOARD = 300

function keyboardUp() {
	vi.spyOn(VisualViewport.prototype, 'height', 'get').mockReturnValue(window.innerHeight - KEYBOARD)

	act(() => {
		window.visualViewport?.dispatchEvent(new Event('resize'))
	})
}

/** A dialog with a focused field near the foot of the screen. Gives its body. */
function renderDialog() {
	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel aria-label="Edit">
				<DialogBody>
					<div style={{ height: window.innerHeight - KEYBOARD }} />
					<Input aria-label="Low" />
					<div style={{ height: window.innerHeight }} />
				</DialogBody>
			</DialogPanel>
		</Dialog>,
	)

	act(() => screen.getByRole('textbox', { name: 'Low' }).focus({ preventScroll: true }))

	return getSlot(document.body, 'dialog-body')
}

it('shows the covered field in one step', () => {
	const body = renderDialog()

	keyboardUp()

	expect(body.scrollTop).toBeGreaterThan(0)

	expect(screen.getByRole('textbox', { name: 'Low' }).getBoundingClientRect().bottom).toBeLessThan(
		body.getBoundingClientRect().bottom,
	)
})
