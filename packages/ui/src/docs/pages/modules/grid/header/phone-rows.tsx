import { Grid } from 'ui/modules/grid'
import { filterableColumns, people } from '../data.tsx'

export default function PhoneRows() {
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			phoneColumns={['name', 'role', 'status']}
			columns={filterableColumns}
			rows={people}
			getKey={(row) => row.id}
			sort={{ defaultValue: [{ column: 'name', direction: 'asc' }], cycle: 'toggle' }}
			search={{}}
		/>
	)
}
