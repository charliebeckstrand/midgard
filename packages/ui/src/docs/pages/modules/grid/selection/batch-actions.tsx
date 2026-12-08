import { useState } from 'react'
import { HoldButton } from 'ui/hold-button'
import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { Person } from '../data.tsx'
import { columns, people } from '../data.tsx'

const selectColumns: GridColumn<Person>[] = [{ id: 'select', selectable: true }, ...columns]

export default function BatchActions() {
	const [rows, setRows] = useState(people)

	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={selectColumns}
			rows={rows}
			getKey={(row) => row.id}
			rowLabel={(row) => row.name}
			selection={{
				batchActions: ({ selection, setSelection }) => (
					<HoldButton
						color="red"
						variant="soft"
						onHoldComplete={() => {
							setRows((prev) => prev.filter((row) => !selection.has(row.id)))

							setSelection(new Set())
						}}
					>
						Delete {selection.size} {selection.size === 1 ? 'person' : 'people'}
					</HoldButton>
				),
			}}
		/>
	)
}
