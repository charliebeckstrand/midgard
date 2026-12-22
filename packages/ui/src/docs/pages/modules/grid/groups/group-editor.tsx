import { useState } from 'react'
import type { GridColumnGroup } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { columns, people } from '../data.tsx'
import { columnGroups } from './data.tsx'

export default function GroupEditor() {
	const [groups, setGroups] = useState<GridColumnGroup[]>(columnGroups)

	// Controlled groups add the group editor to the column manager. With
	// `columnReorder`, the grip of a row drags the column to a group. A press on
	// the grip opens the move menu, which lists the groups.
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
