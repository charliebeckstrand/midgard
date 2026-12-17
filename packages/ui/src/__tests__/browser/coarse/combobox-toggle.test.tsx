import { describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'
import { Combobox, ComboboxLabel, ComboboxOption } from '../../../components/combobox'
import { scale } from '../../../recipes/kata/combobox'
import { frames, getSlot, renderUI, screen } from '../../helpers'
import { HALF_PIXEL } from '../../helpers/geometry/tolerance'
import { budget } from '../helpers/wall-clock'

/**
 * The press area of the default chevron of a `Combobox` on a touch screen. The
 * area goes the same width past each side of the chevron: from its end to the
 * edge of the frame, and from its start over the end of the input. A finger
 * that taps in the area toggles the menu. The browser moves a tap to the
 * nearest element that takes a press, so a chevron that declared no press
 * gave each tap on it or at its start to the input. The mouse half is in
 * `browser/combobox-toggle.test.tsx`.
 */

const TOGGLE = '[data-slot="combobox-toggle"]'

/** More frames than an open waits for a keyboard that does not come (`useKeyboardSettled`). */
const SETTLE_FRAMES = 70

/** A combobox with the default chevron. */
function renderCombobox(size?: (typeof scale)[number]) {
	return renderUI(
		<div style={{ padding: '32px', width: '320px' }}>
			<Combobox size={size} aria-label="State">
				<ComboboxOption value="ca">
					<ComboboxLabel>California</ComboboxLabel>
				</ComboboxOption>
				<ComboboxOption value="ny">
					<ComboboxLabel>New York</ComboboxLabel>
				</ComboboxOption>
			</Combobox>
		</div>,
	)
}

/** The frame, the toggle, and the box of the chevron. */
function measure(container: HTMLElement) {
	const toggle = getSlot(container, 'combobox-toggle')

	const icon = getSlot(toggle, 'icon').getBoundingClientRect()

	const frame = getSlot(container, 'control-frame').getBoundingClientRect()

	return { toggle, icon, frame }
}

/** Whether the input reads the menu as open. */
const expanded = () => screen.getByRole('combobox').getAttribute('aria-expanded')

describe('Combobox chevron press area on a coarse pointer (real browser)', () => {
	it.each(scale)('goes the same width past each side of the chevron at %s', (size) => {
		const { container } = renderCombobox(size)

		const { toggle, icon, frame } = measure(container)

		const end = frame.right - icon.right

		const start = Number.parseFloat(getComputedStyle(toggle, '::before').width)

		expect(end).toBeGreaterThan(0)

		expect(start).toBeNear(end, HALF_PIXEL)

		const y = icon.top + icon.height / 2

		const at = (x: number) => document.elementFromPoint(x, y)

		// Inside the area at each side, the point is in the toggle. Past its start, it is in the input.
		expect(at(icon.left - end + 1)?.closest(TOGGLE)).toBe(toggle)

		expect(at(icon.right + end - 1)?.closest('[data-slot="suffix"]')).toBe(toggle.parentElement)

		expect(at(icon.left - end - 1)).toBe(screen.getByRole('combobox'))
	})

	it('toggles the menu on a tap on the chevron and at its start', async () => {
		const { container } = renderCombobox()

		// The input takes the focus and opens the menu. With no keyboard to settle,
		// the open waits about 60 frames (`useKeyboardSettled`). The case waits
		// for it, so the open does not come after a later tap.
		await commands.tapPointer('[data-slot="combobox-input"]')

		await expect.poll(expanded, { timeout: budget(3000) }).toBe('true')

		const { toggle, icon, frame } = measure(container)

		const box = toggle.getBoundingClientRect()

		// A point 2 px inside the start of the area, as a fraction of the box of the toggle.
		const x = icon.left - (frame.right - icon.right) + 2

		const start = { x: (x - box.left) / box.width, y: 0.5 }

		await commands.tapPointer(TOGGLE, start)

		await expect.poll(expanded).toBe('false')

		// A tap opens the menu when the keyboard settles, as the focus does.
		await commands.tapPointer(TOGGLE, start)

		await expect.poll(expanded, { timeout: budget(3000) }).toBe('true')

		// The center of the chevron.
		await commands.tapPointer(TOGGLE)

		await expect.poll(expanded).toBe('false')
	})
	it('stays closed when a second tap comes before the keyboard settles', async () => {
		renderCombobox()

		// The tap focuses the input and starts an open that waits for the keyboard,
		// about 60 frames with no keyboard. The menu stays closed in that time.
		await commands.tapPointer(TOGGLE)

		expect(expanded()).toBe('false')

		// The second tap cancels the open that waits.
		await commands.tapPointer(TOGGLE)

		// Past the wait of the first tap.
		await frames(SETTLE_FRAMES)

		expect(expanded()).toBe('false')
	})
})
