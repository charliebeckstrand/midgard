import { describe, expect, it } from 'vitest'
import { commands } from 'vitest/browser'
import { Combobox, ComboboxLabel, ComboboxOption } from '../../components/combobox'
import { getSlot, renderUI, screen } from '../helpers'

/**
 * The press area of the default chevron of a `Combobox` with a mouse. The area
 * goes the same width past each side of the chevron, so a press at its start,
 * over the end of the input, toggles the menu as a press at its end does. The
 * finger half, and the width of the area at each step, are in
 * `coarse/combobox-toggle.test.tsx`.
 */

const TOGGLE = '[data-slot="combobox-toggle"]'

/** Whether the input reads the menu as open. */
const expanded = () => screen.getByRole('combobox').getAttribute('aria-expanded')

describe('Combobox chevron press area with a mouse (real browser)', () => {
	it('toggles the menu on a press at the start of the chevron', async () => {
		const { container } = renderUI(
			<div style={{ padding: '32px', width: '320px' }}>
				<Combobox aria-label="State">
					<ComboboxOption value="ca">
						<ComboboxLabel>California</ComboboxLabel>
					</ComboboxOption>
				</Combobox>
			</div>,
		)

		const toggle = getSlot(container, 'combobox-toggle')

		const icon = getSlot(toggle, 'icon').getBoundingClientRect()

		const frame = getSlot(container, 'control-frame').getBoundingClientRect()

		const box = toggle.getBoundingClientRect()

		// A point 2 px inside the start of the area, as a fraction of the box of the toggle.
		const x = icon.left - (frame.right - icon.right) + 2

		const start = { x: (x - box.left) / box.width, y: 0.5 }

		await commands.pressPointer(TOGGLE, start)

		await commands.releasePointer()

		await expect.poll(expanded).toBe('true')

		await commands.pressPointer(TOGGLE, start)

		await commands.releasePointer()

		await expect.poll(expanded).toBe('false')

		await commands.parkPointer()
	})
})
