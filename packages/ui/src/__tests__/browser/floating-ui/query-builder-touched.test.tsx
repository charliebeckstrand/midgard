import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Form } from '../../../modules/form'
import { createGroup, createRule, QueryBuilder, type QueryField } from '../../../modules/query'
import { renderUI, screen, waitFor } from '../../helpers'
import { FieldProbe, getFieldProbe } from '../../helpers/field-probe'

/**
 * The touched mark of a bound QueryBuilder, with the real floating engine. The
 * Add menu and the Select of a rule are portals: they are in the builder, but
 * not in its DOM. The jsdom suite mocks `@floating-ui/react`, so the focus
 * moves of the real focus manager into those panels run only here.
 */
describe('QueryBuilder touched (real browser)', () => {
	const fields: QueryField[] = [
		{ name: 'name', label: 'Name', type: 'text' },
		{ name: 'age', label: 'Age', type: 'number' },
	]

	const focusIn = (role: 'menu' | 'listbox') =>
		waitFor(() => expect(screen.getByRole(role).contains(document.activeElement)).toBe(true))

	it('touches the field when the focus leaves it, and not when the Add menu has the focus', async () => {
		renderUI(
			<Form defaultValues={{ filter: createGroup('and') }}>
				<button type="button">Outside</button>
				<QueryBuilder fields={fields} name="filter" />
				<FieldProbe name="filter" />
			</Form>,
		)

		const probe = getFieldProbe('filter')

		await userEvent.click(screen.getByRole('button', { name: 'Add' }))

		await focusIn('menu')

		await userEvent.keyboard('{ArrowDown}')

		await focusIn('menu')

		expect(probe).toHaveAttribute('data-touched', 'false')

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())

		expect(probe).toHaveAttribute('data-touched', 'false')

		await userEvent.click(screen.getByRole('button', { name: 'Outside' }))

		await waitFor(() => expect(probe).toHaveAttribute('data-touched', 'true'))
	})

	// A press on an item moves the focus to it natively, before the click picks it.
	it('does not touch the field when a press picks an item of the Add menu', async () => {
		renderUI(
			<Form defaultValues={{ filter: createGroup('and') }}>
				<QueryBuilder fields={fields} name="filter" />
				<FieldProbe name="filter" />
			</Form>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Add' }))

		await focusIn('menu')

		await userEvent.click(screen.getByRole('menuitem', { name: 'Add rule' }))

		await waitFor(() => expect(screen.queryByRole('menu')).not.toBeInTheDocument())

		expect(getFieldProbe('filter')).toHaveAttribute('data-touched', 'false')
	})

	it('does not touch the field when the panel of a rule Select has the focus', async () => {
		renderUI(
			<Form defaultValues={{ filter: createGroup('and', [createRule(fields[0])]) }}>
				<QueryBuilder fields={fields} name="filter" />
				<FieldProbe name="filter" />
			</Form>,
		)

		await userEvent.click(screen.getByRole('combobox', { name: 'Field' }))

		await focusIn('listbox')

		await userEvent.keyboard('{ArrowDown}')

		await focusIn('listbox')

		expect(getFieldProbe('filter')).toHaveAttribute('data-touched', 'false')
	})
})
