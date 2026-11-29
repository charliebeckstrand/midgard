import { Grid } from 'ui/modules/grid'
import { employeeColumns, employees } from '../data.tsx'

export default function PinnedColumns() {
	// Scroll the grid to the side: Name and Status stay in place.
	return (
		<Grid
			tableProps={{ 'aria-label': 'Employees' }}
			resizable
			columns={employeeColumns}
			rows={employees}
			getKey={(row) => row.id}
		/>
	)
}
