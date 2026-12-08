import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { Employee } from '../data.tsx'
import { employeeColumns, employees } from '../data.tsx'

const selectColumns: GridColumn<Employee>[] = [
	{ id: 'select', selectable: true },
	...employeeColumns,
]

export default function PinnedSelection() {
	// The selection column stays at the left edge, before the pinned Name column.
	return (
		<Grid
			tableProps={{ 'aria-label': 'Employees' }}
			resizable
			columns={selectColumns}
			rows={employees}
			getKey={(row) => row.id}
			rowLabel={(row) => row.name}
		/>
	)
}
