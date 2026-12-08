import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Form } from '../../../modules/form'
import type { QueryField } from '../../../modules/query'
import { QueryBuilder, createGroup, createRule } from '../../../modules/query'
import { renderUI, screen, waitFor } from '../../helpers'
import { FieldProbe, getFieldProbe } from '../../helpers/field-probe'

/**
 * The touched mark of a bound QueryBuilder, with the real floating engine. The
 * Add menu and the Select of a rule are portals: they are in the builder, but
 * not in its DOM. The jsdom suite mocks `@floating-ui/react`, so the focus
 * moves of the real focus manager into those panels run only here. The Add
 * menu cases are in `floating-motion/field-touched-close.test.tsx`, because
 * only a real exit blurs the focused item at the close.
 */
describe('QueryBuilder touched (real browser)', () => {
	const fields: QueryField[] = [
		{ name: 'name', label: 'Name', type: 'text' },
		{ name: 'age', label: 'Age', type: 'number' },
	]

	const focusIn = () =>
		waitFor(() => expect(screen.getByRole('listbox').contains(document.activeElement)).toBe(true))

	it('does not touch the field when the panel of a rule Select has the focus', async () => {
		renderUI(
			<Form defaultValues={{ filter: createGroup('and', [createRule(fields[0])]) }}>
				<QueryBuilder fields={fields} name="filter" />
				<FieldProbe name="filter" />
			</Form>,
		)

		await userEvent.click(screen.getByRole('combobox', { name: 'Field' }))

		await focusIn()

		await userEvent.keyboard('{ArrowDown}')

		await focusIn()

		expect(getFieldProbe('filter')).toHaveAttribute('data-touched', 'false')
	})
})
