import { Grid } from 'ui/modules/grid'
import { filterableColumns, people } from '../data.tsx'

export default function ColumnFilters() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={filterableColumns}
			rows={people}
			getKey={(row) => row.id}
		/>
	)
}
