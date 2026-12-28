'use client'

import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import type { Seed } from 'shared/queries'
import { Button } from 'ui/button'
import { cn } from 'ui/core'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useHoldToSelect } from '../../hooks/use-hold-to-select'
import type { RecordSelection } from '../../hooks/use-record-selection'
import { useRecordSelection } from '../../hooks/use-record-selection'
import { useFolders } from '../../queries/folders-queries'
import { useRecords } from '../../queries/records-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { scopeRecords } from '../../utilities/collection-scope'
import { formatRecordCount } from '../../utilities/record-count'
import { filterRecords } from '../../utilities/record-filter'
import { sortRecords } from '../../utilities/record-sort'
import type { CollectionBarProps } from '../collection-bar'
import { CollectionBar } from '../collection-bar'
import { useCollectionSettings } from '../collection-settings'
import { EmptyCollection } from '../empty-collection'
import { FilterChips } from '../filter-chips'
import { FilterDrawer } from '../filter-drawer'
import { RecordDrawer } from '../record-drawer'
import type { RecordGridProps } from '../record-grid'
import { RecordGrid } from '../record-grid'
import type { RecordWallProps } from '../record-wall'
import { RecordWall } from '../record-wall'
import { SelectionBar } from '../selection-bar'

/** A page with no record, and the way out of it. */
function NoRecords({ text, children }: { text: string; children: ReactNode }) {
	return (
		<Flex justify="center" align="center" className="grow px-6 pb-24">
			<Stack align="center" gap="lg">
				<Text tone="muted">{text}</Text>

				{children}
			</Stack>
		</Flex>
	)
}

/** Props for {@link Bars}. */
type BarsProps = CollectionBarProps & {
	selection: RecordSelection
	/** Ends the selection. */
	onClear: () => void
}

/** The bar of the collection, or that of the selection while the user selects. Both are in one cell, so the records stay in place. */
function Bars({ selection, onClear, ...props }: BarsProps) {
	const { records } = props

	return (
		<div
			className={cn(
				'grid *:col-start-1 *:row-start-1 *:min-w-0',
				// A long wall scrolls, and the user can select at its end.
				selection.active && 'sticky top-0 z-10 bg-white dark:bg-zinc-900',
			)}
		>
			<div className={selection.active ? 'invisible' : undefined}>
				<CollectionBar {...props} />
			</div>

			{selection.active && (
				<SelectionBar
					records={selection.records}
					total={records.length}
					onSelectAll={() => selection.select(records.map(({ id }) => id))}
					onClear={onClear}
				/>
			)}
		</div>
	)
}

/** Props for {@link ShownRecords}. */
type ShownRecordsProps = RecordWallProps &
	RecordGridProps & {
		/** How many records there are. */
		result: string
		inGrid: boolean
	}

/** The records in the view that the user chose, with their number under them. */
function ShownRecords({ result, inGrid, recordHref, ...props }: ShownRecordsProps) {
	const { records, selection } = props

	const hold = useHoldToSelect((target) => {
		// The Grid numbers its rows in this way too.
		const row = target.closest<HTMLElement>('[data-row-index]')

		const record = records[Number(row?.dataset.rowIndex)]

		if (record) selection.toggle(record.id)
	})

	return (
		<>
			<div {...hold} className="contents pointer-coarse:select-none [-webkit-touch-callout:none]">
				{inGrid ? (
					// The page takes the height of the screen, so many rows scroll between the headers and
					// the count. With few rows, the count is under the last one.
					// A cell has its own padding from `sm`, so the covers line up with the bar.
					<div data-view="grid" className="flex min-h-0 flex-col px-6 sm:px-4">
						<RecordGrid {...props} />
					</div>
				) : (
					<RecordWall
						records={records}
						recordHref={recordHref}
						onOpen={props.onOpen}
						selection={selection}
					/>
				)}
			</div>

			{/* The Grid ends at its last row, so the count has the same space on each side. The covers have space under them. */}
			<Text tone="muted" className={inGrid ? 'px-6 py-4' : 'px-6 pt-2 pb-6'}>
				{result}
			</Text>
		</>
	)
}

/** Props for {@link Collection}. */
export type CollectionProps = {
	/** The records that the page read on the server. */
	records: Seed<VinylRecord[]>
	/** The folders that the page read on the server. */
	folders: Seed<VinylFolder[]>
}

/**
 * The records of the user, as a wall of covers or as a Grid, and the drawer of
 * the one that the address opens. The address can also name a folder or an
 * artist, and a filter, and then the page has only the records of that folder or
 * artist, and only those that match.
 */
export function Collection({ records: storedRecords, folders: storedFolders }: CollectionProps) {
	const { data: records } = useRecords(storedRecords)

	const { data: folders } = useFolders(storedFolders)

	const address = useCollectionAddress()

	const { openId, filter, recordHref, openRecord, closeRecord, showFiltered, showAll } = address

	const { settings } = useCollectionSettings()

	const [managing, setManaging] = useState(false)

	const [filtering, setFiltering] = useState(false)

	const filterButton = useRef<HTMLButtonElement>(null)

	const page = useRef<HTMLDivElement>(null)

	/** The records with no filter. */
	const { records: all, emptyText } = scopeRecords(address, records, folders)

	const shown = sortRecords(filterRecords(all, filter), settings.sort)

	const inGrid = settings.view === 'grid'

	const selection = useRecordSelection(
		shown,
		JSON.stringify([address.artistId, address.folderId, filter]),
	)

	if (records.length === 0) return <EmptyCollection />

	const isFiltered = Object.keys(filter).length > 0

	// Each bar hides or goes when the other one shows, so the focus goes to the box that stays.
	const focusPage = () => page.current?.focus({ preventScroll: true })

	const startSelection = () => {
		focusPage()

		selection.start()
	}

	const endSelection = () => {
		focusPage()

		selection.clear()
	}

	const total = formatRecordCount(all.length)

	const result = isFiltered ? `${shown.length} of ${total}` : total

	return (
		<div ref={page} tabIndex={-1} className="flex min-h-0 grow flex-col outline-none">
			{all.length === 0 ? (
				<NoRecords text={emptyText}>
					<Button
						variant="soft"
						onClick={() => {
							// This button goes with the text, so the focus goes to the box that stays.
							page.current?.focus()

							showAll()
						}}
					>
						Show all
					</Button>
				</NoRecords>
			) : (
				<>
					<Bars
						result={result}
						filtered={isFiltered}
						onFilter={() => setFiltering(true)}
						filterButton={filterButton}
						onSelect={startSelection}
						onManageColumns={shown.length === 0 ? undefined : () => setManaging(true)}
						records={shown}
						selection={selection}
						onClear={endSelection}
					/>

					{isFiltered && (
						<FilterChips
							filter={filter}
							onFilter={showFiltered}
							// The button does not show while the user selects, so it cannot take the focus.
							focusAfter={selection.active ? page : filterButton}
						/>
					)}

					{shown.length === 0 ? (
						<NoRecords text="No records match.">
							<Button
								variant="soft"
								onClick={() => {
									// This button goes with the filter, so the focus goes to the one that stays.
									filterButton.current?.focus()

									showFiltered({})
								}}
							>
								Clear filters
							</Button>
						</NoRecords>
					) : (
						<ShownRecords
							records={shown}
							result={result}
							inGrid={inGrid}
							recordHref={recordHref}
							onOpen={openRecord}
							selection={selection}
							managing={managing}
							onManagingChange={setManaging}
						/>
					)}

					<FilterDrawer
						open={filtering}
						onClose={() => setFiltering(false)}
						records={all}
						filter={filter}
						onFilter={(next) => {
							setFiltering(false)

							showFiltered(next)
						}}
					/>
				</>
			)}

			<RecordDrawer record={records.find((record) => record.id === openId)} onClose={closeRecord} />
		</div>
	)
}
