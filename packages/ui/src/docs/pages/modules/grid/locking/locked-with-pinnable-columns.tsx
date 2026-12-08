import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { Employee } from '../data.tsx'
import { employeeColumns, employees } from '../data.tsx'

// Name is locked to the left. Status is pinned to the right, so a reader can
// release it.
const lockedColumns: GridColumn<Employee>[] = employeeColumns.map((column) => {
	return column.id === 'name' ? { ...column, locked: 'left' } : column
})

export default function LockedWithPinnableColumns() {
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
