import { JsonTree } from 'ui/json-tree'
import type { GridCellClickContext } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import type { Person } from '../data.tsx'
import { columns, people } from '../data.tsx'
import { useClickInspector } from './use-click-inspector.ts'

type PickedCell = { event: string } & Omit<GridCellClickContext<Person>, 'value'> & {
		value: string
	}

export default function DoubleClick() {
	const { picked, pick, ...tree } = useClickInspector<PickedCell>()

	// `onRowDoubleClick` gives the row, and `onCellDoubleClick` gives the same
	// context as `onCellClick`. A double click also fires each click handler twice.
	return (
		<Stack gap="md">
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={columns}
				rows={people}
				getKey={(row) => row.id}
				onCellDoubleClick={(cell) =>
					pick({ event: 'cellDoubleClick', ...cell, value: String(cell.value) })
				}
			/>
			<Text>Last cell double-click: {picked ? null : 'None'}</Text>
			{picked && <JsonTree data={picked} aria-label="Last cell double-click" {...tree} />}
		</Stack>
	)
}
