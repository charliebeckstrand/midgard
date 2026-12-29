'use client'

import type { Ref } from 'react'
import type { GridColumn, GridHandle } from 'ui/modules/grid'
import { Grid } from 'ui/modules/grid'
import type { RecordSelection } from '../../hooks/use-record-selection'
import { useSharedId } from '../../hooks/use-shared-id'
import { useHeldFolders } from '../../queries/folders-queries'
import type { VinylRecord } from '../../types'
import type { ColumnId, RecordPicture } from '../../utilities/collection-settings'
import type { RecordSection } from '../../utilities/record-sections'
import type { RecordSort, SortKey } from '../../utilities/record-sort'
import { NEWEST_FIRST, PRIVATE_KEY } from '../../utilities/record-sort'
import { useCollectionSettings } from '../collection-settings'
import { CoverArt } from '../cover-art'
import { PickMark } from '../pick-mark'
import { VinylDisc } from '../vinyl-disc'
import { gridColumns } from './grid-columns'

/**
 * The columns of a row on a phone. Each has a line of its own beside the cover,
 * and one that the user hid has none. The stars are in a list of their own, so
 * they have a line of their own in a row with no cover too. A record with no
 * stars has two lines.
 */
const PHONE_COLUMNS: readonly [ColumnId, ColumnId, readonly ColumnId[]] = [
	'title',
	'artist',
	['rating'],
]

/** The id of the column of the checkboxes. It is always the first one, so the order in the settings leaves it out. */
const SELECT = 'select'

/** The checkboxes of the rows. A phone has the mark on the cover, so it shows them only when it has no cover to mark. */
function selectColumn(onPhone: boolean): GridColumn<VinylRecord> {
	return { id: SELECT, selectable: true, className: onPhone ? undefined : 'max-sm:hidden' }
}

/** Props for {@link PhonePicture}. */
type PhonePictureProps = {
	record: VinylRecord
	/** What the list shows of the record. */
	picture: RecordPicture
	/** Whether the user chose the record, or `undefined` while the user does not select. */
	picked?: boolean
}

/** The picture of a row on a phone. It has no viewer of its own, because a press belongs to the row, and the open record has the viewer. */
function PhonePicture({ record: { cover, format }, picture, picked }: PhonePictureProps) {
	return (
		<span className="relative block size-full">
			{picture === 'record' ? (
				<VinylDisc format={format} className="size-full" />
			) : (
				<CoverArt src={cover?.thumbnail} className="size-full" />
			)}

			{picked !== undefined && <PickMark picked={picked} className="absolute end-1 top-1 size-5" />}
		</span>
	)
}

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
	onOpen: (id: string) => void
	/** The records that the user selects. A shared page has none, and so no checkboxes. */
	selection?: RecordSelection
	/** The column manager is open. */
	managing: boolean
	onManagingChange: (managing: boolean) => void
	/** Receives the commands of the Grid. */
	ref?: Ref<GridHandle>
}

/**
 * The collection as rows. The page sorts the records for the covers too, so the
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

	const { picture, coverSize, sort, hidden, order, pins } = settings

	const folders = useHeldFolders() ?? []

	const isShared = useSharedId() !== undefined

	const recordColumns = gridColumns(settings, folders, selection?.active).filter(
		({ id }) => !isShared || id !== PRIVATE_KEY,
	)

	// The Grid adds to this set, so it has the order of the presses.
	const selected = new Set(selection?.picked.map(({ id }) => id))

	// The Grid shows a pinned column, also when it is hidden.
	const showsCovers = !hidden.includes('Cover') || (pins.Cover ?? 'none') !== 'none'

	return (
		<Grid<VinylRecord>
			ref={ref}
			tableProps={{ 'aria-label': 'Records' }}
			columns={
				selection
					? [selectColumn(selection.active && !showsCovers), ...recordColumns]
					: recordColumns
			}
			rows={records}
			getKey={({ id }) => id}
			rowLabel={({ title }) => title}
			rowSection={section}
			onRowClick={({ id }) => (selection?.active ? selection.toggle(id) : onOpen(id))}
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
				// The menu of the bar sorts on a phone, in each view.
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
			phoneColumns={PHONE_COLUMNS}
			phoneLead={
				showsCovers
					? (record) => (
							<PhonePicture
								record={record}
								picture={picture}
								picked={selection?.active ? selected.has(record.id) : undefined}
							/>
						)
					: undefined
			}
			phoneLeadSize={coverSize}
			resizable={false}
			pagination={false}
			maxHeight="fill"
			header={{ position: 'sticky' }}
		/>
	)
}
