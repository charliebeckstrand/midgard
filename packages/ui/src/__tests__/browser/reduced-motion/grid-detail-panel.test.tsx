import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { userEvent } from 'vitest/browser'
import type { GridColumn, GridProps } from '../../../modules/grid'
import { Grid } from '../../../modules/grid'
import { renderUI, screen, waitFor } from '../../helpers'

type Row = { id: number; name: string }

const rows: Row[] = Array.from({ length: 200 }, (_, index) => ({
	id: index + 1,
	name: `Name ${index + 1}`,
}))

const columns: GridColumn<Row>[] = [
	{ id: 'expand', expander: true },
	{ id: 'name', title: 'Name', cell: (row) => row.name },
]

/** A windowed grid whose open panel holds a button that closes it. */
function ClosableGrid(props: Partial<GridProps<Row>>) {
	const [value, setValue] = useState<Set<string | number>>(new Set([2]))

	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={columns}
			rows={rows}
			getKey={(row) => row.id}
			maxHeight="400px"
			expandable={{
				value,
				onValueChange: setValue,
				render: () => (
					<button type="button" onClick={() => setValue(new Set())}>
						Close
					</button>
				),
			}}
			{...props}
		/>
	)
}

/**
 * The focus of a windowed master-detail panel for a reader who asks for reduced
 * motion. The panel then leaves the window in the commit of its close, so its
 * row component is not there to give the focus back. `grid-detail-panel.test.tsx`
 * of the `browser` instance holds the panel that stays mounted for its close.
 */
describe('grid detail panel under reduced motion (real browser)', () => {
	it('gives the focus to the expander when a control in a windowed panel closes it', async () => {
		renderUI(<ClosableGrid />)

		await userEvent.click(await screen.findByRole('button', { name: 'Close' }))

		await waitFor(() =>
			expect(screen.getByRole('button', { name: 'Details for row 2' })).toHaveFocus(),
		)
	})

	it('gives the focus to the table of a windowed cursor grid', async () => {
		renderUI(<ClosableGrid navigable />)

		await userEvent.click(await screen.findByRole('button', { name: 'Close' }))

		await waitFor(() => expect(screen.getByRole('grid', { name: 'People' })).toHaveFocus())
	})
})
