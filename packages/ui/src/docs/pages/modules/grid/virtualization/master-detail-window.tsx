import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Text } from 'ui/text'
import { personStatuses, roles } from '../../../../data/people.ts'
import type { Person } from '../data.tsx'
import { columns, longPeople } from '../data.tsx'

const expandColumns: GridColumn<Person>[] = [{ id: 'expand', expander: true }, ...columns]

export default function MasterDetailWindow() {
	// More than 100 rows in a scroll region, so the grid renders only the rows
	// in view. The window holds each row and each open detail. A closed detail
	// does not render, so it keeps no state.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={expandColumns}
			rows={longPeople}
			getKey={(row) => row.id}
			rowLabel={(row) => row.name}
			header={{ position: 'sticky' }}
			maxHeight="320px"
			expandable={{
				render: (row) => (
					<Text size="sm" tone="muted">
						{row.email} · {roles[row.role]} · {personStatuses[row.status]}
					</Text>
				),
			}}
		/>
	)
}
