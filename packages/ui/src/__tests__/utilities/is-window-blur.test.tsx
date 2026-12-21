import { describe, expect, it } from 'vitest'
import { isWindowBlur } from '../../utilities/is-window-blur'
import { fireEvent, renderUI, screen, setupUser } from '../helpers'

describe('isWindowBlur', () => {
	it('tells a blur of the window from a move of the focus', async () => {
		const seen: boolean[] = []

		renderUI(<input onBlur={(event) => seen.push(isWindowBlur(event))} />)

		const user = setupUser()

		await user.click(screen.getByRole('textbox'))

		// The window blurs the element, which stays the active element.
		fireEvent.blur(screen.getByRole('textbox'))

		await user.tab()

		expect(seen).toEqual([true, false])
	})
})
