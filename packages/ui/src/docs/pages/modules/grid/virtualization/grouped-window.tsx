import { Grid } from 'ui/modules/grid'
import { columns, longPeople } from '../data.tsx'

export default function GroupedWindow() {
	// More than 100 rows under `maxHeight`, so the grid renders only the rows
	// in view. The window holds the group headers and the rows as one list. A
	// row out of the window unmounts.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={columns}
			rows={longPeople}
			getKey={(row) => row.id}
			groupBy={{ value: 'role' }}
			header={{ position: 'sticky' }}
			maxHeight="320px"
		/>
	)
}
