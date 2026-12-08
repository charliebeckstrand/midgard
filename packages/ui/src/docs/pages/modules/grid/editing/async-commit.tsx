import { useState } from 'react'
import type { GridCellChange, GridCellRefusal } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { EditHelp, applyChanges, initialPeople, personColumns } from './people.tsx'

// The check of the mock server: it refuses an empty name and the name "Error".
function refuseNames(changes: GridCellChange[]): GridCellRefusal[] {
	return changes.flatMap((change) => {
		const name = String(change.value ?? '').trim()

		if (change.columnId !== 'name' || (name !== '' && name !== 'Error')) return []

		return [
			{
				rowKey: change.rowKey,
				columnId: change.columnId,
				error: name === '' ? 'Enter a name.' : 'Enter a different name.',
			},
		]
	})
}

export default function AsyncCommit() {
	const [people, setPeople] = useState(initialPeople)

	// The cells of a save stay pending until the promise settles. The promise
	// gives the refused cells, and the grid keeps the value of a refused cell
	// as an edit, with the error under it.
	const onCommit = async (changes: GridCellChange[]) => {
		await new Promise((resolve) => setTimeout(resolve, 800))

		const refused = refuseNames(changes)

		const accepted = changes.filter(
			(change) =>
				!refused.some((cell) => cell.rowKey === change.rowKey && cell.columnId === change.columnId),
		)

		setPeople((prev) => applyChanges(prev, accepted))

		return refused
	}

	return (
		<>
			<EditHelp label="Async commit help">
				Save an empty name, or the name Error, to see the server refuse it.
			</EditHelp>
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={personColumns}
				rows={people}
				getKey={(row) => row.id}
				rowLabel={(row) => row.name}
				editable={{ session: 'managed', scope: 'cell', onCommit }}
			/>
		</>
	)
}
