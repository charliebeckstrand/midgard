'use client'

import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import type { Seed } from 'shared/queries'
import { Button } from 'ui/button'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useFolders } from '../../queries/folders-queries'
import { useRecords } from '../../queries/records-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { scopeRecords } from '../../utilities/collection-scope'
import { formatRecordCount } from '../../utilities/record-count'
import { filterRecords } from '../../utilities/record-filter'
import { sortRecords } from '../../utilities/record-sort'
import { CollectionBar } from '../collection-bar'
import { useCollectionSettings } from '../collection-settings'
import { EmptyCollection } from '../empty-collection'
import { FilterChips } from '../filter-chips'
import { FilterDrawer } from '../filter-drawer'
import { RecordDrawer } from '../record-drawer'
import { RecordGrid } from '../record-grid'
import { RecordWall } from '../record-wall'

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

	if (records.length === 0) return <EmptyCollection />

	/** The records with no filter. */
	const { records: all, emptyText } = scopeRecords(address, records, folders)

	const shown = sortRecords(filterRecords(all, filter), settings.sort)

	const isFiltered = Object.keys(filter).length > 0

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
					<CollectionBar
						result={result}
						filtered={isFiltered}
						onFilter={() => setFiltering(true)}
						filterButton={filterButton}
						onManageColumns={shown.length === 0 ? undefined : () => setManaging(true)}
					/>

					{isFiltered && (
						<FilterChips
							filter={filter}
							onFilter={showFiltered}
							result={result}
							filterButton={filterButton}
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
						<>
							{settings.view === 'grid' ? (
								// The page takes the height of the screen, so many rows scroll between the headers and
								// the count. With few rows, the count is under the last one.
								// A cell has its own padding from `sm`, so the covers line up with the bar.
								<div data-view="grid" className="flex min-h-0 flex-col px-6 max-sm:grow sm:px-4">
									<RecordGrid
										records={shown}
										onOpen={openRecord}
										managing={managing}
										onManagingChange={setManaging}
									/>
								</div>
							) : (
								<RecordWall records={shown} recordHref={recordHref} onOpen={openRecord} />
							)}

							<Text tone="muted" className="px-6 pt-2 pb-6 max-sm:hidden">
								{result}
							</Text>
						</>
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
