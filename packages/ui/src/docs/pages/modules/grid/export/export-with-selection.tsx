import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { Person } from '../data.tsx'
import { filterableColumns, people } from '../data.tsx'

const selectColumns: GridColumn<Person>[] = [
	{ id: 'select', selectable: true },
	...filterableColumns,
]

export default function ExportWithSelection() {
	// While rows are selected, an export takes only the selected rows.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			exportable={{ types: ['csv', 'excel'], toolbar: true }}
			columns={selectColumns}
			rows={people}
			getKey={(row) => row.id}
			rowLabel={(row) => row.name}
		/>
	)
}
