'use client'

import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import type { Seed } from 'shared/queries'
import { Button } from 'ui/button'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useRecords } from '../../queries/records-queries'
import type { VinylRecord } from '../../types'
import { recordsBy } from '../../utilities/artist-credit'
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
	initial: Seed<VinylRecord[]>
}

/**
 * The records of the user, as a wall of covers or as a Grid, and the drawer of
 * the one that the address opens. The address can also name an artist and a
 * filter, and then the page has only the records of that artist, and only those
 * that match.
 */
export function Collection({ initial }: CollectionProps) {
	const { data: records } = useRecords(initial)

	const { openId, artistId, filter, recordHref, openRecord, closeRecord, showFiltered, showAll } =
		useCollectionAddress()

	const { settings } = useCollectionSettings()

	const [managing, setManaging] = useState(false)

	const [filtering, setFiltering] = useState(false)

	const filterButton = useRef<HTMLButtonElement>(null)

	if (records.length === 0) return <EmptyCollection />

	/** The records with no filter. */
	const all = artistId === null ? records : recordsBy(artistId, records)

	const shown = sortRecords(filterRecords(all, filter), settings.sort)

	const isFiltered = Object.keys(filter).length > 0

	const total = all.length === 1 ? '1 record' : `${all.length} records`

	const result = isFiltered ? `${shown.length} of ${total}` : total

	return (
		<>
			{all.length === 0 ? (
				// Such as after the user removes the last record of the artist.
				<NoRecords text="No records by this artist.">
					<Button variant="soft" onClick={showAll}>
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
					) : settings.view === 'grid' ? (
						// The page takes the height of the screen, so the rows scroll under the bar and the headers.
						// A cell has its own padding from `sm`, so the covers line up with the bar.
						<div data-view="grid" className="flex min-h-0 grow flex-col px-6 sm:px-4 sm:pb-4">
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
		</>
	)
}
