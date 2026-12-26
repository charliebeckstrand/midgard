import { describe, expect, it, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Input } from '../../../components/input'
import { act, frames, getSlot, renderUI, screen, waitFor } from '../../helpers'
import { hasIntermediate, sampleWindow, settledRect } from '../helpers/sample'
import { budget, pause } from '../helpers/wall-clock'

/**
 * The travel of a dialog back to its full box when the on-screen keyboard is at
 * rest. Chromium shows no keyboard, so each case sets the height of the visual
 * viewport and sends its `resize`. The half with reduced motion is
 * `reduced-motion/overlay-keyboard-travel.test.tsx`.
 */

const KEYBOARD = 300

/** Sets the height of the visual viewport and sends its `resize`. */
function setViewportHeight(height: number) {
	vi.spyOn(VisualViewport.prototype, 'height', 'get').mockReturnValue(height)

	act(() => {
		window.visualViewport?.dispatchEvent(new Event('resize'))
	})
}

/** The keyboard goes up for the field of the dialog. */
function keyboardUp() {
	act(() => {
		screen.getByRole('textbox', { name: 'Name' }).focus()
	})

	setViewportHeight(window.innerHeight - KEYBOARD)
}

/** The field loses the focus, and the keyboard goes down. */
function keyboardDown() {
	act(() => {
		screen.getByRole('textbox', { name: 'Name' }).blur()
	})

	setViewportHeight(window.innerHeight)
}

/** A dialog that is taller than the room over the keyboard, at rest. */
async function renderDialog(height: 'auto' | 'fit') {
	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel height={height} footer={false} aria-label="Search">
				<Input aria-label="Name" />
				<div style={{ height: window.innerHeight - KEYBOARD }} />
			</DialogPanel>
		</Dialog>,
	)

	return settledRect(getSlot(document.body, 'dialog'), { frames: 5 })
}

describe('the travel of a dialog after the on-screen keyboard', () => {
	it.each(['auto', 'fit'] as const)(
		'moves a dialog with height %s to its rest place in one motion',
		async (height) => {
			const panel = await renderDialog(height)

			const rest = panel.getBoundingClientRect()

			keyboardUp()

			// A `fit` panel pins its height until its travel down to the fit lands.
			// The observer of the panel starts the travel two frames later at most.
			await frames(2)

			await waitFor(() => expect(panel.style.height).toBe(''), { timeout: budget(2000) })

			const fitted = panel.getBoundingClientRect()

			expect(fitted.height).toBeLessThan(rest.height)

			const boxes = await sampleWindow(() => panel.getBoundingClientRect(), keyboardDown, {
				duration: 1200,
			})

			const heights = boxes.map((box) => box.height)

			const tops = boxes.map((box) => box.top)

			expect(hasIntermediate(heights, fitted.height, rest.height)).toBe(true)

			// The panel grows and never shrinks, and its top goes to its rest place
			// and never past it. A travel of the panel that chases the box does both.
			expect(heights).toEqual(heights.toSorted((a, b) => a - b))

			expect(Math.max(...tops)).toBeLessThanOrEqual(rest.top + 1)

			expect(heights.at(-1)).toBeCloseTo(rest.height, 0)

			expect(tops.at(-1)).toBeCloseTo(rest.top, 0)
		},
	)

	it('fits the box at once when the keyboard comes back in the travel', async () => {
		const panel = await renderDialog('fit')

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		const fitted = box.offsetHeight

		keyboardDown()

		await waitFor(() => expect(box.offsetHeight).toBeGreaterThan(fitted), {
			timeout: budget(2000),
			interval: 10,
		})

		keyboardUp()

		expect(box.offsetHeight).toBe(fitted)

		// A travel that goes on would move the box in the next frames.
		await pause(300)

		expect(box.offsetHeight).toBe(fitted)

		// The panel stops with the box, so a later change of its content travels.
		expect(panel.getBoundingClientRect().bottom).toBeLessThanOrEqual(fitted)
	})

	it('holds the box when the keyboard comes back before its rest', async () => {
		await renderDialog('fit')

		const box = getSlot(document.body, 'overlay')

		keyboardUp()

		const fitted = box.offsetHeight

		keyboardDown()

		keyboardUp()

		await pause(300)

		expect(box.offsetHeight).toBe(fitted)
	})
})
