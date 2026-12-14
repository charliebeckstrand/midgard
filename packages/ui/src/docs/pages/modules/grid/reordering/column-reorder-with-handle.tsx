import { Grid } from 'ui/modules/grid'
import { columns, people } from '../data.tsx'

export default function ColumnReorderWithHandle() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columnReorder
			columns={columns}
			rows={people}
			getKey={(row) => row.id}
		/>
	)
}
