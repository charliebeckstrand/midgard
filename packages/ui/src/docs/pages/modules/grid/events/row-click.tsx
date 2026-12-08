import { Pencil } from 'lucide-react'
import { IconButton } from 'ui/icon-button'
import { JsonTree } from 'ui/json-tree'
import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Person } from '../data.tsx'
import { columns, people } from '../data.tsx'
import { useClickInspector } from './use-click-inspector.ts'

const actionColumns: GridColumn<Person>[] = [
	...columns,
	{
		id: 'actions',
		actions: (row) => <IconButton color="blue" aria-label={`Edit ${row.name}`} icon={<Pencil />} />,
	},
]

export default function RowClick() {
	const { picked, pick, ...tree } = useClickInspector<Person>()

	// A click on a control in a cell, such as the edit button, is not a row
	// click. Tab into the grid, move with the arrow keys, and press Enter or
	// Space to click a row.
	return (
		<Stack gap="md">
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={actionColumns}
				rows={people}
				getKey={(row) => row.id}
				onRowClick={pick}
			/>
			<Text>Last row click: {picked ? null : 'None'}</Text>
			{picked && <JsonTree data={picked} aria-label="Last row click" {...tree} />}
		</Stack>
	)
}
