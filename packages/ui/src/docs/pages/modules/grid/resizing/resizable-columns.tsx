import { Grid } from 'ui/modules/grid'
import { columns, people } from '../data.tsx'

export default function ResizableColumns() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			resizable
			columns={columns}
			rows={people}
			getKey={(row) => row.id}
		/>
	)
}
