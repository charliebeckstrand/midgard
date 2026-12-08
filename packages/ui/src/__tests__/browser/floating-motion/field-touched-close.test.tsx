import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import { Form } from '../../../modules/form'
import type { QueryField } from '../../../modules/query'
import { QueryBuilder, createGroup } from '../../../modules/query'
import { Wysiwyg, WysiwygToolbar } from '../../../modules/wysiwyg'
import { renderUI, screen, waitFor } from '../../helpers'
import { FieldProbe, getFieldProbe } from '../../helpers/field-probe'
import { editable } from '../helpers/wysiwyg'

/**
 * The touched mark of a bound field as a panel that opens from it closes with
 * the focus inside. The closing surface becomes inert and blurs the focused
 * element to `<body>` before the focus goes back into the field. The real
 * Motion is necessary: the instant Motion mock removes the surface in the
 * commit that closes it, so the blur does not occur.
 */
describe('Field touched at the close of a panel (real Motion)', () => {
	const fields: QueryField[] = [{ name: 'name', label: 'Name', type: 'text' }]

	const focusInMenu = () =>
		waitFor(() => expect(screen.getByRole('menu').contains(document.activeElement)).toBe(true))

	it('does not touch a QueryBuilder field when Escape closes its Add menu', async () => {
		renderUI(
			<Form defaultValues={{ filter: createGroup('and') }}>
				<button type="button">Outside</button>
				<QueryBuilder fields={fields} name="filter" />
				<FieldProbe name="filter" />
			</Form>,
		)

		const probe = getFieldProbe('filter')

		const add = screen.getByRole('button', { name: 'Add' })

		await userEvent.click(add)

		await focusInMenu()

		await userEvent.keyboard('{ArrowDown}')

		await focusInMenu()

		expect(probe).toHaveAttribute('data-touched', 'false')

		await userEvent.keyboard('{Escape}')

		await waitFor(() => expect(add).toHaveFocus())

		expect(probe).toHaveAttribute('data-touched', 'false')

		await userEvent.click(screen.getByRole('button', { name: 'Outside' }))

		await waitFor(() => expect(probe).toHaveAttribute('data-touched', 'true'))
	})

	it('touches a QueryBuilder field when a press outside closes its Add menu', async () => {
		renderUI(
			<Form defaultValues={{ filter: createGroup('and') }}>
				<button type="button">Outside</button>
				<QueryBuilder fields={fields} name="filter" />
				<FieldProbe name="filter" />
			</Form>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Add' }))

		await focusInMenu()

		await userEvent.click(screen.getByRole('button', { name: 'Outside' }))

		await waitFor(() => expect(getFieldProbe('filter')).toHaveAttribute('data-touched', 'true'))
	})

	// A press on text moves the focus to `<body>` with no `focusin`, and the
	// close of an outside press gives the focus back to nothing.
	it('touches a QueryBuilder field when a press on text closes its Add menu', async () => {
		renderUI(
			<Form defaultValues={{ filter: createGroup('and') }}>
				<p>Outside</p>
				<QueryBuilder fields={fields} name="filter" />
				<FieldProbe name="filter" />
			</Form>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Add' }))

		await focusInMenu()

		await userEvent.click(screen.getByText('Outside'))

		await waitFor(() => expect(getFieldProbe('filter')).toHaveAttribute('data-touched', 'true'))
	})

	it('does not touch a QueryBuilder field when Enter picks an item of its Add menu', async () => {
		renderUI(
			<Form defaultValues={{ filter: createGroup('and') }}>
				<QueryBuilder fields={fields} name="filter" />
				<FieldProbe name="filter" />
			</Form>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Add' }))

		await focusInMenu()

		await userEvent.keyboard('{ArrowDown}')

		await waitFor(() => expect(screen.getByRole('menuitem', { name: 'Add rule' })).toHaveFocus())

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.getByRole('combobox', { name: 'Field' })).toBeInTheDocument())

		await waitFor(() =>
			expect(document.querySelector('[data-slot=floating-surface]')).not.toBeInTheDocument(),
		)

		expect(getFieldProbe('filter')).toHaveAttribute('data-touched', 'false')
	})

	it('does not touch a QueryBuilder field when a press picks an item of its Add menu', async () => {
		renderUI(
			<Form defaultValues={{ filter: createGroup('and') }}>
				<QueryBuilder fields={fields} name="filter" />
				<FieldProbe name="filter" />
			</Form>,
		)

		await userEvent.click(screen.getByRole('button', { name: 'Add' }))

		await focusInMenu()

		await userEvent.click(screen.getByRole('menuitem', { name: 'Add rule' }))

		await waitFor(() =>
			expect(document.querySelector('[data-slot=floating-surface]')).not.toBeInTheDocument(),
		)

		expect(getFieldProbe('filter')).toHaveAttribute('data-touched', 'false')
	})

	it.each([
		['Escape', () => userEvent.keyboard('{Escape}')],
		['Cancel', () => userEvent.click(screen.getByRole('button', { name: 'Cancel' }))],
	])('does not touch a Wysiwyg field when %s closes its link dialog', async (_, dismiss) => {
		renderUI(
			<Form defaultValues={{ notes: 'Ship it' }}>
				<Wysiwyg aria-label="Notes" name="notes">
					<WysiwygToolbar actions={['link']} />
				</Wysiwyg>
				<FieldProbe name="notes" />
			</Form>,
		)

		await editable()

		await userEvent.keyboard('{Shift>}{Tab}{/Shift}')

		const link = screen.getByRole('button', { name: 'Link' })

		await waitFor(() => expect(link).toHaveFocus())

		await userEvent.keyboard('{Enter}')

		await waitFor(() => expect(screen.getByRole('textbox', { name: 'Text' })).toHaveFocus())

		await dismiss()

		await waitFor(() => expect(link).toHaveFocus())

		await waitFor(() =>
			expect(document.querySelector('[data-slot=dialog]')).not.toBeInTheDocument(),
		)

		expect(getFieldProbe('notes')).toHaveAttribute('data-touched', 'false')
	})
})
