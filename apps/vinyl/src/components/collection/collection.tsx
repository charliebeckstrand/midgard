'use client'

import { AnimatePresence } from 'motion/react'
import type { ReactNode } from 'react'
import { lazy, useDeferredValue, useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Seed } from 'shared/queries'
import { Button } from 'ui/button'
import { cn } from 'ui/core'
import { useA11yAnnouncements, useIdleLoad, useIntentLoad } from 'ui/hooks'
import { MotionRoot } from 'ui/primitives/motion'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useToast } from 'ui/toast'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useHoldToSelect } from '../../hooks/use-hold-to-select'
import { useRecordSelection } from '../../hooks/use-record-selection'
import { useSharedId } from '../../hooks/use-shared-id'
import { useFolders } from '../../queries/folders-queries'
import { useRecords } from '../../queries/records-queries'
import { useSharing } from '../../queries/sharing-queries'
import type { Sharing, VinylFolder, VinylRecord } from '../../types'
import { scopeRecords } from '../../utilities/collection-scope'
import { formatRecordCount } from '../../utilities/record-count'
import { filterRecords } from '../../utilities/record-filter'
import { sortRecords } from '../../utilities/record-sort'
import { CollectionBar } from '../collection-bar'
import { useCollectionSettings } from '../collection-settings'
import { EmptyCollection } from '../empty-collection'
import { FilterChips } from '../filter-chips'
import { FilterDrawer } from '../filter-drawer'
import type { RecordDrawerProps } from '../record-drawer'
import type { RecordGridProps } from '../record-grid'
import type { RecordWallProps } from '../record-wall'
import { RecordWall } from '../record-wall'
import { SelectionBar } from '../selection-bar'
import { TrackFill } from '../track-fill'

const loadGrid = () => import('../record-grid')

/** The Grid is a large part of the code of the page, and the covers do not need it. The server still renders it, for a user who chose it. */
const RecordGrid = lazy(() => loadGrid().then((module) => ({ default: module.RecordGrid })))

const loadDrawer = () => import('../record-drawer')

const RecordDrawer = lazy(() => loadDrawer().then((module) => ({ default: module.RecordDrawer })))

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

/**
 * The drawer of the open record. A record that the address opens is in the
 * server render, so the drawer paints with the page. The hydration then waits
 * for the code of the drawer. On a page that opens with no record, the drawer
 * comes once its code loads.
 */
function OpenRecord(props: RecordDrawerProps) {
	const { toast } = useToast()

	const { module, request } = useIntentLoad(loadDrawer)

	const open = props.record !== undefined

	const [opensWithPage] = useState(open)

	const load = useEffectEvent(() =>
		request(
			() => {},
			() => {
				toast({ severity: 'error', title: "Couldn't open the record." })

				// The record closes, so the next press opens it, and loads again.
				props.onClose()
			},
		),
	)

	// The address can open a record before the idle load.
	useEffect(() => {
		if (open) load()
	}, [open])

	if (opensWithPage) return <RecordDrawer {...props} />

	return module && <module.RecordDrawer {...props} />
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

	const hold = useHoldToSelect((index) => {
		const record = records[index]

		if (record) selection?.toggle(record.id)
	})

	return (
		<>
			<div
				{...(selection && hold)}
				className={cn(
					'contents',
					selection && 'pointer-coarse:select-none [-webkit-touch-callout:none]',
				)}
			>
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

			{/* The card of the selection covers no record at the end. */}
			{selection?.active && <div className="h-20 shrink-0" />}
		</>
	)
}

/** Props for {@link Collection}. */
export type CollectionProps = {
	/** The records that the page read on the server. */
	records: Seed<VinylRecord[]>
	/** The folders that the page read on the server. */
	folders: Seed<VinylFolder[]>
	/** How others reach the collection. A shared page leaves it out. */
	sharing?: Seed<Sharing>
}

/**
 * The records of the user, or of the collection that the page shares, as a wall of covers or as a Grid, and the drawer of
 * the one that the address opens. The address can also name a folder or an
 * artist, and a filter, and then the page has only the records of that folder or
 * artist, and only those that match.
 */
export function Collection({
	records: storedRecords,
	folders: storedFolders,
	sharing: storedSharing,
}: CollectionProps) {
	const { data: records } = useRecords(storedRecords)

	const { data: folders } = useFolders(storedFolders)

	const { data: sharing } = useSharing(storedSharing)

	const isShared = useSharedId() !== undefined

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

	// The covers stay until the Grid is ready, also while its code loads. The switch of the bar changes at once.
	const inGrid = useDeferredValue(settings.view) === 'grid'

	useIdleLoad(loadGrid)

	const selection = useRecordSelection(
		shown,
		JSON.stringify([address.artistId, address.folderId, filter]),
	)

	useA11yAnnouncements(
		selection.active ? `${formatRecordCount(selection.records.length)} selected` : undefined,
	)

	if (records.length === 0) return <EmptyCollection />

	const isFiltered = Object.keys(filter).length > 0

	const endSelection = () => {
		// The card goes with its buttons, so the focus goes to the box that stays.
		page.current?.focus({ preventScroll: true })

		selection.clear()
	}

	const total = formatRecordCount(all.length)

	const result = isFiltered ? `${shown.length} of ${total}` : total

	return (
		<div ref={page} tabIndex={-1} className="flex min-h-0 grow flex-col outline-none">
			{/* The drawer is before the records, so the browser parses it before its first paint. */}
			<OpenRecord record={records.find((record) => record.id === openId)} onClose={closeRecord} />

			<CollectionBar
				result={result}
				filtered={isFiltered}
				onFilter={all.length === 0 && !isFiltered ? undefined : () => setFiltering(true)}
				filterButton={filterButton}
				onSelect={selection.active ? undefined : selection.start}
				onSelectAll={() => selection.select(shown.map(({ id }) => id))}
				sharing={sharing}
				onManageColumns={shown.length === 0 ? undefined : () => setManaging(true)}
				records={shown}
			/>

			<MotionRoot>
				<AnimatePresence>
					{selection.active && (
						<SelectionBar
							selection={selection}
							total={shown.length}
							inGrid={inGrid}
							onClear={endSelection}
						/>
					)}
				</AnimatePresence>
			</MotionRoot>

			{isFiltered && (
				<FilterChips filter={filter} onFilter={showFiltered} focusAfter={filterButton} />
			)}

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
			) : shown.length === 0 ? (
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
					selection={isShared ? undefined : selection}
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

			<TrackFill records={records} />
		</div>
	)
}
