import { useState } from 'react'
import type { GridColumnGroup } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { columns, people } from '../data.tsx'
import { columnGroups } from './data.tsx'

export default function GroupEditor() {
	const [groups, setGroups] = useState<GridColumnGroup[]>(columnGroups)

	// Controlled groups add the group editor to the column manager. With
	// `columnReorder`, drag a column to a group by its grip, or press the grip and
	// select the group from the move menu.
	return (
		<Grid
			tableProps={{ 'aria-label': 'People' }}
			columns={columns}
			rows={people}
			getKey={(row) => row.id}
			columnGroups={{ value: groups, onValueChange: setGroups }}
			columnManager={{ toolbar: true }}
			columnReorder
		/>
	)
}
