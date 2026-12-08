import { Redo2, Undo2 } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Kbd } from 'ui/kbd'
import type { GridHandle, GridHistoryState } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import { Flex } from 'ui/structure/flex'
import { PointerHint } from '../../../../kit/pointer-hint.tsx'
import { ShortcutHint } from '../../../../kit/shortcut-hint.tsx'
import { EditHelp, applyChanges, initialPeople, personColumns } from './people.tsx'

export default function UndoAndRedo() {
	const [people, setPeople] = useState(initialPeople)

	const gridRef = useRef<GridHandle>(null)

	const [steps, setSteps] = useState<GridHistoryState>({ canUndo: false, canRedo: false })

	// `history` records each save. An undo sends the old values through
	// `onCommit`, and a redo sends the new values again.
	return (
		<>
			<Flex justify="between" align="center">
				<Flex gap="sm">
					<Button variant="soft" disabled={!steps.canUndo} onClick={() => gridRef.current?.undo()}>
						<Icon icon={<Undo2 />} />
						Undo
					</Button>
					<Button variant="soft" disabled={!steps.canRedo} onClick={() => gridRef.current?.redo()}>
						<Icon icon={<Redo2 />} />
						Redo
					</Button>
				</Flex>
				<EditHelp label="Undo help">
					<PointerHint
						mouseText={
							<>
								Edit a cell, then press{' '}
								<Kbd>
									<ShortcutHint keyName="Z" />
								</Kbd>{' '}
								to undo the save.
							</>
						}
						touchText="Edit a cell, then tap Undo."
					/>
				</EditHelp>
			</Flex>
			<Grid
				tableProps={{ 'aria-label': 'People' }}
				ref={gridRef}
				columns={personColumns}
				rows={people}
				getKey={(row) => row.id}
				rowLabel={(row) => row.name}
				editable={{
					session: 'managed',
					scope: 'cell',
					history: true,
					onHistoryChange: setSteps,
					onCommit: (changes) => setPeople((prev) => applyChanges(prev, changes)),
				}}
			/>
		</>
	)
}
