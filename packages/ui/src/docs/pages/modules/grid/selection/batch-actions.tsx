import { useState } from 'react'
import { HoldButton } from 'ui/hold-button'
import { Grid, type GridColumn } from 'ui/modules/grid'
import { ResetButton } from '../../../../kit/reset-button.tsx'
import { columns, type Person, people } from '../data.tsx'

const selectColumns: GridColumn<Person>[] = [{ id: 'select', selectable: true }, ...columns]

export default function BatchActions() {
	const [rows, setRows] = useState(people)

	return (
		<>
			{rows.length === 0 && <ResetButton onClick={() => setRows(people)} />}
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
		</>
	)
}
