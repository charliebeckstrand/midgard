import { expect, it, vi } from 'vitest'
import { Dialog, DialogBody, DialogPanel } from '../../../components/dialog'
import { Input } from '../../../components/input'
import { act, getSlot, renderUI, screen } from '../../helpers'
import { hasIntermediate, sampleWindow } from '../helpers/sample'

/**
 * The body of a dialog glides to the field that the on-screen keyboard covers.
 * Chromium shows no keyboard, so the case sets the height of the visual viewport and
 * sends its `resize`. The half with reduced motion is
 * `reduced-motion/overlay-keyboard-reveal.test.tsx`.
 */

const KEYBOARD = 300

function keyboardUp() {
	vi.spyOn(VisualViewport.prototype, 'height', 'get').mockReturnValue(window.innerHeight - KEYBOARD)

	act(() => {
		window.visualViewport?.dispatchEvent(new Event('resize'))
	})
}

/** A dialog with a focused field near the foot of the screen. Gives its body. */
function renderDialog(field = <Input aria-label="Low" />) {
	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel aria-label="Edit">
				<DialogBody>
					<div style={{ height: window.innerHeight - KEYBOARD }} />
					{field}
					<div style={{ height: window.innerHeight }} />
				</DialogBody>
			</DialogPanel>
		</Dialog>,
	)

	act(() => screen.getByRole('textbox', { name: 'Low' }).focus({ preventScroll: true }))

	return getSlot(document.body, 'dialog-body')
}

it('glides the body to the covered field', async () => {
	const body = renderDialog()

	const tops = await sampleWindow(() => body.scrollTop, keyboardUp, { duration: 1200 })

	const end = tops.at(-1) ?? 0

	expect(end).toBeGreaterThan(0)

	expect(hasIntermediate(tops, 0, end)).toBe(true)
})

// The body measures the field after the inner scroller moves, not at the start of a glide.
it('shows a field that its own scroller cuts at the top', async () => {
	const body = renderDialog(
		<div data-testid="scroller" style={{ height: 200, overflowY: 'auto' }}>
			<Input aria-label="Low" />
			<div style={{ height: 400 }} />
		</div>,
	)

	screen.getByTestId('scroller').scrollTop = 30

	await sampleWindow(() => body.scrollTop, keyboardUp, { duration: 1200 })

	expect(screen.getByRole('textbox', { name: 'Low' }).getBoundingClientRect().bottom).toBeLessThan(
		body.getBoundingClientRect().bottom,
	)
})
