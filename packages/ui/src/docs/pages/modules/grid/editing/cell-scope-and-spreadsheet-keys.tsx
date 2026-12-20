import { useState } from 'react'
import type { GridCellRef, GridEditableOptions } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { PointerHint } from '../../../../kit/pointer-hint.tsx'
import type { Person } from './people.tsx'
import { EditHelp, applyChanges, initialPeople, personColumns } from './people.tsx'

// The cell that the session edits, by its column and the person of its row. A sort
// moves the rows, so the place of a row does not name it.
function CellStatus({ cell, people }: { cell: GridCellRef | null; people: Person[] }) {
	if (!cell) return 'Value: Empty'

	const column =
		personColumns.find((candidate) => candidate.id === cell.columnId)?.title ?? cell.columnId

	const name = people.find((person) => person.id === cell.rowKey)?.name ?? String(cell.rowKey)

	return `Value: ${column}, ${name}`
}

export default function CellScopeAndSpreadsheetKeys({
	commitOn,
}: {
	commitOn: NonNullable<GridEditableOptions['commitOn']>
}) {
	const [people, setPeople] = useState(initialPeople)

	const [editingCell, setEditingCell] = useState<GridCellRef | null>(null)

	// With `scope: 'cell'`, the session edits one cell at a time, and Enter and
	// Tab move it as in a spreadsheet. `commitOn` sets what else saves the cell.
	return (
		<>
			<Flex justify="between" align="center">
				<Text size="sm" tone="muted">
					<CellStatus cell={editingCell} people={people} />
				</Text>
				<EditHelp label="Editing help">
					<PointerHint
						mouseText="Double-click a cell to edit it, then press Enter or Tab to save and move."
						touchText="Double-tap a cell to edit it. On a phone the cell opens in a drawer, so tap Save. On a tablet, press Return to save and move down."
					/>
				</EditHelp>
			</Flex>
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={personColumns}
				rows={people}
				getKey={(row) => row.id}
				rowLabel={(row) => row.name}
				editable={{
					session: 'managed',
					scope: 'cell',
					commitOn,
					onCellChange: setEditingCell,
					onCommit: (changes) => setPeople((prev) => applyChanges(prev, changes)),
				}}
			/>
		</>
	)
}
