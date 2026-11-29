import { Grid } from 'ui/modules/grid'
import { columns } from '../data.tsx'

export default function Loading() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			loading
			columns={columns}
			rows={[]}
			getKey={(row) => row.id}
		/>
	)
}
