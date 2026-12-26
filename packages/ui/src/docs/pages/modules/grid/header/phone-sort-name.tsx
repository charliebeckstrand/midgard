import { Grid } from 'ui/modules/grid'
import { filterableColumns, people } from '../data.tsx'

export default function PhoneSortName() {
	// On a phone, the sort button shows its icon alone. `iconOnly: false` adds the
	// title of the sorted column.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			phoneColumns={['name', 'role', 'status']}
			columns={filterableColumns}
			rows={people}
			getKey={(row) => row.id}
			sort={{
				defaultValue: [{ column: 'name', direction: 'asc' }],
				toolbar: { iconOnly: false },
			}}
			search={{}}
		/>
	)
}
