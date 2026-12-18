import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Button } from '../../components/button'
import type { GridColumn } from '../../modules/grid'
import { Grid } from '../../modules/grid'
import { renderUI, screen, waitFor } from '../helpers'

/**
 * A focused control of the toolbar or the footer of a grid can leave the DOM.
 * The focus then goes to the `<table>` of the grid, and not to the page (WCAG
 * 2.4.3). Real browser: the drop of the focus to `<body>` at a removal needs a
 * focus engine.
 */
describe('grid focus keep (real browser)', () => {
	type Row = { id: number; name: string }

	const columns: GridColumn<Row>[] = [{ id: 'name', title: 'Name', cell: (row) => row.name }]

	const rows: Row[] = [{ id: 1, name: 'Alice' }]

	const getKey = (row: Row) => row.id

	/** A button. A click on it removes it from the DOM. */
	function Dismiss() {
		const [shown, setShown] = useState(true)

		return shown && <Button onClick={() => setShown(false)}>Dismiss</Button>
	}

	// A cursor grid has the `grid` role on its `<table>`.
	it.each([
		['the toolbar', { toolbar: <Dismiss /> }, 'table'],
		['the toolbar of a cursor grid', { toolbar: <Dismiss />, navigable: true }, 'grid'],
		['the footer', { footer: { content: () => <Dismiss /> } }, 'table'],
	] as const)(
		'gives the focus to the table when a focused control of %s leaves',
		async (_, props, role) => {
			const user = userEvent.setup()

			renderUI(
				<Grid
					tableProps={{ 'aria-label': 'People' }}
					columns={columns}
					rows={rows}
					getKey={getKey}
					{...props}
				/>,
			)

			await user.click(screen.getByRole('button', { name: 'Dismiss' }))

			await waitFor(() => expect(screen.getByRole(role, { name: 'People' })).toHaveFocus())
		},
	)
})
