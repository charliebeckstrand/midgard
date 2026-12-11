import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Person } from '../data.tsx'
import { columns, people } from '../data.tsx'

const expandColumns: GridColumn<Person>[] = [{ id: 'expand', expander: true }, ...columns]

export default function GroupedExpandableRows() {
	// Under `groupBy`, each leaf opens its panel under it. A panel closes with
	// its group, and opens again with the group.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People by role' }}
			columns={expandColumns}
			rows={people}
			getKey={(row) => row.id}
			rowLabel={(row) => row.name}
			groupBy={{ value: 'role', defaultExpanded: true }}
			expandable={{
				render: (row) => (
					<Stack gap="sm">
						<Text className="font-medium">{row.name}</Text>
						<Text size="sm" tone="muted">
							{row.email}
						</Text>
					</Stack>
				),
			}}
		/>
	)
}
