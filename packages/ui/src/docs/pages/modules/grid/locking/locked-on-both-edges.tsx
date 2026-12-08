import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { Employee } from '../data.tsx'
import { employeeColumns, employees } from '../data.tsx'

// Name is locked to the left and Status to the right.
const lockedColumns: GridColumn<Employee>[] = employeeColumns.map((column) => {
	if (column.id === 'name') return { ...column, locked: 'left' }

	return column.id === 'status' ? { ...column, locked: 'right' } : column
})

export default function LockedOnBothEdges() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'Employees' }}
			resizable
			columns={lockedColumns}
			rows={employees}
			getKey={(row) => row.id}
			columnManager={{ toolbar: true }}
		/>
	)
}
