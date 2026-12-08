import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { roles } from '../../../../data/people.ts'
import type { Person } from '../data.tsx'
import { StatusBadge, columns, people } from '../data.tsx'

const expandColumns: GridColumn<Person>[] = [{ id: 'expand', expander: true }, ...columns]

export default function ExpandableRows() {
	// An `expander` column holds the chevron, and `render` gives the detail of a row.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={expandColumns}
			rows={people}
			getKey={(row) => row.id}
			rowLabel={(row) => row.name}
			expandable={{
				defaultValue: new Set([1]),
				render: (row) => (
					<Stack gap="sm">
						<Text className="font-medium">{row.name}</Text>
						<Text size="sm" tone="muted">
							{row.email} · {roles[row.role]}
						</Text>
						<StatusBadge status={row.status} />
					</Stack>
				),
			}}
		/>
	)
}
