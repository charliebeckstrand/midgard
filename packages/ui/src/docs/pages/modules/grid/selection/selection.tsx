import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Text } from 'ui/text'
import { PointerHint } from '../../../../kit/pointer-hint.tsx'
import type { Person } from '../data.tsx'
import { columns, people } from '../data.tsx'

const selectColumns: GridColumn<Person>[] = [{ id: 'select', selectable: true }, ...columns]

export default function Selection() {
	// Shift with a click selects the span from the last checked row.
	// `isRowSelectable` disables the checkbox of an inactive person, and the span
	// and select-all skip that row.
	return (
		<>
			<Text tone="muted">
				<PointerHint
					mouseText="Shift-click a checkbox to select each row from the last one that you checked"
					touchText="Tap a checkbox to select its row"
				/>
			</Text>
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={selectColumns}
				rows={people}
				getKey={(row) => row.id}
				rowLabel={(row) => row.name}
				selection={{ isRowSelectable: (row) => row.status === 'active' }}
			/>
		</>
	)
}
