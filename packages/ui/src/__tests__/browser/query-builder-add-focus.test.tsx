import { describe, expect, it, vi } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { QueryField } from '../../modules/query'
import { QueryBuilder } from '../../modules/query'
import { renderUI, screen, waitFor, within } from '../helpers'

/**
 * An add from the Add menu moves the focus to the first control of the new
 * node (WCAG 2.4.3). The menu closes in the same step, and its close gives the
 * focus back to its trigger. The add must still take the focus, so this runs
 * with the real menu and the real focus of the browser (CONVENTIONS §10.3).
 *
 * The focus ring follows the input of the add. After a click, the new control
 * gets the focus without a ring, because WebKit shows the ring for a focus from
 * a script, also after a tap. After a key press, the ring shows.
 */
describe('QueryBuilder add focus (real browser)', () => {
	const fields: QueryField[] = [{ name: 'name', label: 'Name', type: 'text' }]

	/** The options of each call of `focus` on `element`. */
	function focusCalls(focus: ReturnType<typeof spyFocus>, element: HTMLElement) {
		return focus.mock.calls.filter((_, index) => focus.mock.contexts[index] === element)
	}

	function spyFocus() {
		return vi.spyOn(HTMLElement.prototype, 'focus')
	}

	async function add(item: string) {
		await userEvent.click(screen.getByRole('button', { name: 'Add' }))

		await userEvent.click(await screen.findByRole('menuitem', { name: item }))

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
	}

	it('focuses the field select of a new rule after the menu closes', async () => {
		renderUI(<QueryBuilder fields={fields} />)

		await add('Add rule')

		expect(document.activeElement).toBe(screen.getByRole('combobox', { name: 'Field' }))
	})

	it('focuses the field select in a new group after the menu closes', async () => {
		renderUI(<QueryBuilder fields={fields} />)

		await add('Add group')

		const group = screen.getByRole('group', { name: 'Condition group' })

		expect(document.activeElement).toBe(within(group).getByRole('combobox', { name: 'Field' }))
	})

	it('gives the new rule the focus without a ring after a click', async () => {
		renderUI(<QueryBuilder fields={fields} />)

		const focus = spyFocus()

		await add('Add rule')

		const field = screen.getByRole('combobox', { name: 'Field' })

		expect(document.activeElement).toBe(field)

		expect(focusCalls(focus, field)).toEqual([[{ focusVisible: false }]])

		expect(field.matches(':focus-visible')).toBe(false)
	})

	it('gives the new rule the focus with a ring after a key press', async () => {
		renderUI(<QueryBuilder fields={fields} />)

		const focus = spyFocus()

		await userEvent.tab()

		expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add' }))

		await userEvent.keyboard('{Enter}')

		const item = await screen.findByRole('menuitem', { name: 'Add rule' })

		await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('menu')))

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(document.activeElement).toBe(item))

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

		const field = screen.getByRole('combobox', { name: 'Field' })

		expect(document.activeElement).toBe(field)

		expect(focusCalls(focus, field)).toEqual([[undefined]])

		expect(field.matches(':focus-visible')).toBe(true)
	})
})
