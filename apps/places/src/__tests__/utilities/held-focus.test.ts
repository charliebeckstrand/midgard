// @vitest-environment jsdom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { heldFocus } from '../../utilities/held-focus'

/** A button with the focus, in a root of its own. jsdom gives no ring, so `ring` states it. */
function focusButton({ ring }: { ring: boolean }) {
	const root = document.createElement('div')

	const button = document.createElement('button')

	root.append(button)

	document.body.append(root)

	onTestFinished(() => root.remove())

	button.focus()

	vi.spyOn(button, 'matches').mockReturnValue(ring)

	return root
}

describe('heldFocus', () => {
	it('shows a ring only where the focused element shows one', () => {
		expect(heldFocus(focusButton({ ring: true }))).toMatchObject({
			options: { focusVisible: true },
		})

		expect(heldFocus(focusButton({ ring: false }))).toMatchObject({
			options: { focusVisible: false },
		})
	})

	it('holds nothing for an element outside the root, or for the body', () => {
		const root = focusButton({ ring: true })

		expect(heldFocus(document.createElement('div'))).toBeNull()

		root.remove()

		expect(heldFocus(document.body)).toBeNull()
	})
})
