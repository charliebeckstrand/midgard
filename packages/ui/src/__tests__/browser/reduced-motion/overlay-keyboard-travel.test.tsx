import { expect, it, vi } from 'vitest'
import { Dialog, DialogPanel } from '../../../components/dialog'
import { Input } from '../../../components/input'
import { act, getSlot, renderUI, screen } from '../../helpers'
import { hasIntermediate, sampleWindow } from '../helpers/sample'

/**
 * A dialog takes its full box back in one step under reduced motion, when the
 * on-screen keyboard goes down. Chromium shows no keyboard, so each case sets
 * the height of the visual viewport and sends its `resize`. The half with full motion is
 * `motion/overlay-keyboard-travel.test.tsx`.
 */

const KEYBOARD = 300

/** Sets the height of the visual viewport and sends its `resize`. */
function setViewportHeight(height: number) {
	vi.spyOn(VisualViewport.prototype, 'height', 'get').mockReturnValue(height)

	act(() => {
		window.visualViewport?.dispatchEvent(new Event('resize'))
	})
}

it('gives the box of a dialog back in one step', async () => {
	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel height="fit" footer={false} aria-label="Search">
				<Input aria-label="Name" />
				<div style={{ height: window.innerHeight - KEYBOARD }} />
			</DialogPanel>
		</Dialog>,
	)

	const panel = getSlot(document.body, 'dialog')

	const rest = panel.getBoundingClientRect().height

	act(() => {
		screen.getByRole('textbox', { name: 'Name' }).focus()
	})

	setViewportHeight(window.innerHeight - KEYBOARD)

	const fitted = panel.getBoundingClientRect().height

	expect(fitted).toBeLessThan(rest)

	const heights = await sampleWindow(
		() => panel.getBoundingClientRect().height,
		() => setViewportHeight(window.innerHeight),
		{ duration: 600 },
	)

	expect(hasIntermediate(heights, fitted, rest)).toBe(false)

	expect(heights.at(-1)).toBeCloseTo(rest, 0)
})

// The page moves with the keyboard on iOS also under reduced motion. The top moves
// with the page, so the panel is still on the screen.
it('moves the top of the box with the page as the keyboard of iOS goes up', async () => {
	vi.spyOn(navigator, 'platform', 'get').mockReturnValue('iPhone')

	renderUI(
		<Dialog open onOpenChange={() => {}}>
			<DialogPanel footer={false} aria-label="Search">
				<Input aria-label="Name" />
			</DialogPanel>
		</Dialog>,
	)

	const box = getSlot(document.body, 'overlay')

	act(() => {
		screen.getByRole('textbox', { name: 'Name' }).focus()
	})

	vi.spyOn(VisualViewport.prototype, 'offsetTop', 'get').mockReturnValue(40)

	const tops = await sampleWindow(
		() => box.getBoundingClientRect().top,
		() => setViewportHeight(window.innerHeight - KEYBOARD),
		{ duration: 600 },
	)

	expect(hasIntermediate(tops, 0, 40)).toBe(true)

	expect(tops.at(-1)).toBeCloseTo(40, 0)
})
