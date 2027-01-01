'use client'

import type { Ref } from 'react'
import type { GridHandle } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { RecordSelection } from '../../hooks/use-record-selection'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldFolders } from '../../queries/folders-queries'
import type { VinylRecord } from '../../types'
import type { ColumnId } from '../../utilities/collection-settings'
import type { RecordSection } from '../../utilities/record-sections'
import type { RecordSort, SortKey } from '../../utilities/record-sort'
import { NEWEST_FIRST, PRIVATE_KEY } from '../../utilities/record-sort'
import { useCollectionSettings } from '../collection-settings'
import { gridColumns } from './grid-columns'

/** The id of the column of the checkboxes. It is always the first one, so the order in the settings leaves it out. */
const SELECT = 'select'

/**
 * The sort after a header clears `sort`: the newest first, as in a new
 * collection. That is also the last step of "Date added", so there the header
 * starts again with the oldest first.
 */
function clearedSort({ by }: RecordSort): RecordSort {
	return by === NEWEST_FIRST.by ? { by, direction: 'asc' } : NEWEST_FIRST
}

/** Props for {@link RecordGrid}. */
export type RecordGridProps = {
	/** The records, in the order of the sort. */
	records: readonly VinylRecord[]
	/** Gives the subtitle of a record. A sort with no subtitles leaves it out. */
	section?: RecordSection
	/** Fires with the id of the record that the user opens. */
	onOpen: (id: string, trigger: HTMLElement) => void
	/** The records that the user selects. A shared page has none, and so no checkboxes. */
	selection?: RecordSelection
	/** The column manager is open. */
	managing: boolean
	onManagingChange: (managing: boolean) => void
	/** Receives the commands of the Grid. */
	ref?: Ref<GridHandle>
}

/**
 * The collection on a wide screen. The page sorts the records for the covers too, so the
 * Grid shows them in the order that it gets, and a press on a header only
 * changes the setting.
 */
export function RecordGrid({
	records,
	section,
	onOpen,
	selection,
	managing,
	onManagingChange,
	ref,
}: RecordGridProps) {
	const { settings, changeSettings } = useCollectionSettings()

	const { sort, hidden, order, pins } = settings

	const folders = useHeldFolders() ?? []

	const isShared = useSharedId() !== undefined

	const recordColumns = gridColumns(settings, folders).filter(
		({ id }) => !isShared || id !== PRIVATE_KEY,
	)

	// The Grid adds to this set, so it has the order of the presses.
	const selected = new Set(selection?.picked.map(({ id }) => id))

	return (
		<Grid<VinylRecord>
			ref={ref}
			tableProps={{ 'aria-label': 'Records' }}
			columns={selection ? [{ id: SELECT, selectable: true }, ...recordColumns] : recordColumns}
			rows={records}
			getKey={({ id }) => id}
			rowLabel={({ title }) => title}
			rowSection={section}
			onRowClick={({ id }, event) =>
				selection?.active ? selection.toggle(id) : onOpen(id, event.currentTarget)
			}
			selection={
				selection && {
					value: selected,
					onValueChange: (next) => selection.select(next as Set<string>),
				}
			}
			sort={{
				manual: true,
				value: [{ column: sort.by, direction: sort.direction }],
				onValueChange: (sorts) => {
					// The setting has one key. A press with Shift adds the new key after the present one.
					const next = sorts.at(-1)

					changeSettings({
						sort: next
							? { by: next.column as SortKey, direction: next.direction }
							: clearedSort(sort),
					})
				},
				// The header of the page has the sort menu.
				toolbar: false,
			}}
			columnManager={{
				toolbar: false,
				open: managing,
				onOpenChange: onManagingChange,
				hidden: new Set(hidden),
				onHiddenChange: (next) => changeSettings({ hidden: [...next] as ColumnId[] }),
			}}
			columnOrder={{
				value: [SELECT, ...order],
				onValueChange: (next) =>
					changeSettings({ order: next.filter((id) => id !== SELECT) as ColumnId[] }),
			}}
			pinning={{ value: pins, onValueChange: (next) => changeSettings({ pins: next }) }}
			// The menu of a cell or a header would export only the columns on view.
			exportable={false}
			resizable={false}
			pagination={false}
			maxHeight="fill"
			header={{ position: 'sticky' }}
		/>
	)
}
