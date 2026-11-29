import { JsonTree } from 'ui/json-tree'
import { Grid, type GridCellClickContext } from 'ui/modules/grid'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { columns, type Person, people } from '../data.tsx'
import { useClickInspector } from './use-click-inspector.ts'

type PickedCell = Omit<GridCellClickContext<Person>, 'value'> & { value: string }

export default function CellClick() {
	const { picked, pick, ...tree } = useClickInspector<PickedCell>()

	// The context of a cell gives its row, its column, and its value. Tab into
	// the grid, move with the arrow keys, and press Enter to click a cell.
	return (
		<Stack gap="md">
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={columns}
				rows={people}
				getKey={(row) => row.id}
				onCellClick={(cell) => pick({ ...cell, value: String(cell.value) })}
			/>
			<Text>Last cell click: {picked ? null : 'None'}</Text>
			{picked && <JsonTree data={picked} aria-label="Last cell click" {...tree} />}
		</Stack>
	)
}
