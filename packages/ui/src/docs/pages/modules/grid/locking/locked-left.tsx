import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { Employee } from '../data.tsx'
import { employeeColumns, employees } from '../data.tsx'

// A locked column stays at its edge, and no control releases it. Name is
// locked to the left, and no other column is pinned.
const lockedColumns: GridColumn<Employee>[] = employeeColumns.map((column) => {
	if (column.id === 'name') return { ...column, locked: 'left' }

	return column.id === 'status' ? { ...column, pinned: undefined } : column
})

export default function LockedLeft() {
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
