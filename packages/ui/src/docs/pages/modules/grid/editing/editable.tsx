import { Check, Pencil, Trash, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { IconButton } from 'ui/icon-button'
import type { GridColumn } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Flex } from 'ui/structure/flex'
import { PointerHint } from '../../../../kit/pointer-hint.tsx'
import type { Person } from './people.tsx'
import { EditHelp, applyChanges, initialPeople, personColumns } from './people.tsx'

export default function Editable() {
	const [people, setPeople] = useState(initialPeople)

	// The pencil opens its row with focus in the first editor, and the check
	// saves the row. With `session: 'managed'`, a double click, Enter, F2, or a
	// key on a cell also edits its row.
	const columns = useMemo(
		(): GridColumn<Person>[] => [
			...personColumns,
			{
				id: 'actions',
				actions: (row, { editing, edit, save, discard }) =>
					editing ? (
						<Flex gap="sm">
							<IconButton color="green" aria-label="Save row" onClick={save} icon={<Check />} />
							<IconButton
								color="red"
								aria-label="Discard row edits"
								onClick={discard}
								icon={<X />}
							/>
						</Flex>
					) : (
						<Flex gap="sm">
							<IconButton color="blue" aria-label="Edit row" onClick={edit} icon={<Pencil />} />
							<IconButton
								color="red"
								aria-label="Delete row"
								onClick={() => setPeople((prev) => prev.filter((person) => person.id !== row.id))}
								icon={<Trash />}
							/>
						</Flex>
					),
			},
		],
		[],
	)

	return (
		<>
			<EditHelp label="Editing help">
				<PointerHint
					mouseText="Double-click a cell or click the pencil to edit its row."
					touchText="Double-tap a cell or tap the pencil to edit its row. On a phone the row opens in a drawer, with Cancel and Save."
				/>
			</EditHelp>
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				columns={columns}
				rows={people}
				getKey={(row) => row.id}
				rowLabel={(row) => row.name}
				editable={{
					session: 'managed',
					onCommit: (changes) => setPeople((prev) => applyChanges(prev, changes)),
				}}
			/>
		</>
	)
}
