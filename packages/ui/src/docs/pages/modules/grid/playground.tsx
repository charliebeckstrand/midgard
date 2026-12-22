import { Grid } from 'ui/modules/grid'
import { columns, people } from './data.tsx'

export default function GridPlayground() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={columns.slice(0, 3)}
			rows={people.slice(0, 3)}
			getKey={(row) => row.id}
		/>
	)
}
