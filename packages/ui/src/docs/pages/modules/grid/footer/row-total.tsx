import { Grid } from 'ui/modules/grid'
import { columns, people } from '../data.tsx'

export default function RowTotal() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={columns}
			rows={people}
			getKey={(row) => row.id}
			footer={{ rowTotal: true }}
		/>
	)
}
