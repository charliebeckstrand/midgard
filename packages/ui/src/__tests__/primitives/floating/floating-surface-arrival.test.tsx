import { describe, expect, it, vi } from 'vitest'
import { ColorPicker } from '../../../components/color'
import { DatePicker } from '../../../components/date-picker'
import { getSlot, renderUI, screen, setupUser, waitFor } from '../../helpers'

/**
 * The arrival focus of a picker panel goes through `focusFromInput`, as each
 * focus that the library moves does. After a pointer press, the focus on a
 * target that takes no typed text thus asks for no ring (`focusVisible: false`).
 * WebKit shows the ring for a focus from a script, also after a tap, so a focus
 * that the engine gives shows a ring there.
 */
describe('the arrival focus of a picker panel', () => {
	it.each([
		{
			name: 'ColorPicker',
			render: () => renderUI(<ColorPicker defaultValue="#3b82f6" />),
			trigger: (container: HTMLElement) => getSlot(container, 'color-picker-button'),
		},
		{
			name: 'DatePicker',
			render: () => renderUI(<DatePicker aria-label="Due date" />),
			trigger: () => screen.getByRole('combobox', { name: 'Due date' }),
		},
	])('asks for no ring after a pointer press on the $name trigger', async (item) => {
		const user = setupUser()

		const { container } = item.render()

		const focus = vi.spyOn(HTMLElement.prototype, 'focus')

		await user.click(item.trigger(container))

		const dialog = await screen.findByRole('dialog')

		await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))

		const arrival = focus.mock.contexts.findIndex((element) => dialog.contains(element as Node))

		expect(arrival).toBeGreaterThanOrEqual(0)

		expect(focus.mock.calls[arrival]?.[0]).toEqual({ preventScroll: true, focusVisible: false })
	})
})
