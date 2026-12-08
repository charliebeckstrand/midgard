import { useState } from 'react'
import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { Person } from '../data.tsx'
import { columns, people } from '../data.tsx'

const dragColumns: GridColumn<Person>[] = [{ id: 'drag', dragHandle: true }, ...columns]

export default function RowReorder() {
	const [rows, setRows] = useState(people)

	// A `dragHandle` column holds the grip. `onReorder` gives the rows in their
	// new order.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={dragColumns}
			rows={rows}
			getKey={(row) => row.id}
			rowLabel={(row) => row.name}
			rowReorder={{ onReorder: setRows }}
		/>
	)
}
