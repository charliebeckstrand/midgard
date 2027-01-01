'use client'

import { RotateCw } from 'lucide-react'
import { AnimatePresence } from 'motion/react'
import { useSearchParams } from 'next/navigation'
import type { ReactNode, RefObject } from 'react'
import {
	lazy,
	memo,
	startTransition,
	useCallback,
	useDeferredValue,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useOptimistic,
	useRef,
	useState,
} from 'react'
import type { Seed } from 'shared/queries'
import { Alert } from 'ui/alert'
import { Button } from 'ui/button'
import { cn } from 'ui/core'
import {
	useA11yAnnouncements,
	useHydrated,
	useIdleLoad,
	useIntentLoad,
	useMediaQuery,
} from 'ui/hooks'
import { Icon } from 'ui/icon'
import type { GridHandle } from 'ui/modules/grid'
import { MotionRoot } from 'ui/primitives/motion'
import { Flex } from 'ui/structure/flex'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { useToast } from 'ui/toast'
import { useCollectionAddress } from '../../hooks/use-collection-address'
import { useFailedRefresh } from '../../hooks/use-failed-refresh'
import { useHoldToSelect } from '../../hooks/use-hold-to-select'
import { useKeptPlace } from '../../hooks/use-kept-place'
import { useRecordSelection } from '../../hooks/use-record-selection'
import { useSharedId } from '../../hooks/use-shared-id'
import { useTracksAhead } from '../../hooks/use-tracks-ahead'
import { useFolders } from '../../queries/folders-queries'
import { useRecords } from '../../queries/records-queries'
import type { VinylFolder, VinylRecord } from '../../types'
import { scopeRecords } from '../../utilities/collection-scope'
import { formatRecordCount } from '../../utilities/record-count'
import { filterRecords } from '../../utilities/record-filter'
import { RECORD_SECTIONS } from '../../utilities/record-sections'
import type { SortKey } from '../../utilities/record-sort'
import { sortRecords } from '../../utilities/record-sort'
import type { AlbumViewerProps } from '../album-viewer'
import { CollectionControls } from '../collection-controls'
import { useCollectionSettings } from '../collection-settings'
import { DiscogsNotice } from '../discogs-notice'
import { EmptyCollection } from '../empty-collection'
import { FilterChips } from '../filter-chips'
import { FilterDialog } from '../filter-dialog'
import type { RecordGridProps } from '../record-grid'
import type { RecordWallProps } from '../record-wall'
import { RecordWall } from '../record-wall'
import { SelectionBar } from '../selection-bar'
import { PhoneList } from './phone-list'

const loadGrid = () => import('../record-grid')

/** The Grid is a large part of the code of the page, and the wall does not need it. The server still renders it, for a user who chose it. */
const RecordGrid = lazy(() => loadGrid().then((module) => ({ default: module.RecordGrid })))

const loadViewer = () => import('../album-viewer')

const AlbumViewer = lazy(() => loadViewer().then((module) => ({ default: module.AlbumViewer })))

/** Props for {@link NoRecords}. */
type NoRecordsProps = {
	/** How many records the page has with no filter. */
	total: number
	/** Why the page has none with no filter. */
	emptyText: string
	onShowAll: () => void
	onClearFilters: () => void
}

/** A folder, an artist, or a filter with no record, and the way out of it. */
function NoRecords({ total, emptyText, onShowAll, onClearFilters }: NoRecordsProps) {
	return (
		<Flex justify="center" align="center" className="grow px-6 pb-24">
			<Stack align="center" gap="lg">
				<Text tone="muted">{total === 0 ? emptyText : 'No records match.'}</Text>

				<Button variant="soft" onClick={total === 0 ? onShowAll : onClearFilters}>
					{total === 0 ? 'Show all' : 'Clear filters'}
				</Button>
			</Stack>
		</Flex>
	)
}

// Enter comes from the Grid's table. Its active cell identifies the row,
// while the table itself takes focus on return.
function recordOrigin(id: string, trigger: HTMLElement | null) {
	const active = trigger?.getAttribute('aria-activedescendant')
	const row = active ? document.getElementById(active)?.closest('tr') : trigger

	return {
		id,
		trigger: trigger?.closest('table') ?? trigger ?? undefined,
		thumbnail: row?.querySelector<HTMLImageElement>('img[data-cover]') ?? undefined,
	}
}

type OpenRecordProps = AlbumViewerProps & {
	page: RefObject<HTMLDivElement | null>
}

/**
 * The viewer of the open record. A record that the address opens is in the
 * server render, so the viewer paints with the page. The hydration then waits
 * for the code of the viewer. On a page that opens with no record, the viewer
 * comes once its code loads.
 */
function OpenRecord({ page, ...props }: OpenRecordProps) {
	const { toast } = useToast()

	const { module, request, preload } = useIntentLoad(loadViewer)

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

	// A finger can reach a record before the idle load. Only the click opens it.
	useEffect(() => {
		const root = page.current

		if (!root || module) return

		const prepare = ({ target }: PointerEvent) => {
			if (target instanceof Element && target.closest('[data-row-index]')) preload()
		}

		root.addEventListener('pointerdown', prepare, true)

		return () => root.removeEventListener('pointerdown', prepare, true)
	}, [module, page, preload])

	// The address can open a record before the idle load.
	useEffect(() => {
		if (open) load()
	}, [open])

	if (opensWithPage) return <AlbumViewer {...props} />

	return module && <module.AlbumViewer {...props} />
}

/** The server and the first hydration render leave the choice of list to CSS. */
function usePhoneList(): boolean | undefined {
	// Rotation can also request the lazy Grid. Keep the phone rows until it is ready.
	const hydrated = useHydrated()
	const narrow = useMediaQuery('(width < 40rem)')
	const phone = useDeferredValue(hydrated ? narrow : undefined)

	useIdleLoad(phone === false ? loadGrid : null)

	return phone
}

/** Props for {@link ShownRecords}. */
type ShownRecordsProps = Omit<RecordWallProps & RecordGridProps, 'section'> & {
	inList: boolean
	phone: boolean | undefined
	sort: SortKey
}

/** The records in the view that the user chose. */
function ShownRecords({ inList, phone, sort, recordHref, ...props }: ShownRecordsProps) {
	const { records, selection } = props

	const section = RECORD_SECTIONS[sort]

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
				{/* CSS selects the first list. Keep its rows when the browser reports the width. */}
				{inList && phone !== false && (
					<div className={cn('contents', phone === undefined && 'sm:hidden')}>
						<PhoneList
							records={records}
							section={section}
							selection={selection}
							onOpen={props.onOpen}
						/>
					</div>
				)}
				{inList && !phone && (
					// The page takes the height of the screen, so many rows scroll under the headers.
					// The foot of the page has the space under the rows.
					// A cell has its own padding from `sm`, so the covers line up with the header.
					<div
						data-view="list"
						className={cn(
							'flex min-h-0 flex-col px-6 sm:px-4',
							phone === undefined && 'max-sm:hidden',
						)}
					>
						<RecordGrid {...props} section={section} />
					</div>
				)}
				{!inList && (
					<RecordWall
						records={records}
						section={section}
						recordHref={recordHref}
						onOpen={props.onOpen}
						selection={selection}
					/>
				)}
			</div>

			{/* The card of the selection covers no record at the end. */}
			{selection?.active && <div className="h-22 shrink-0" />}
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
 * The page of a collection: its records as a wall or as a list, the viewer
 * of the one that the address opens, and its foot. The address can also name a folder or an
 * artist, and a filter, and then the page has only the records of that folder or
 * artist, and only those that match.
 */
export function Collection({ records: storedRecords, folders: storedFolders }: CollectionProps) {
	const records = useRecords(storedRecords)

	const folders = useFolders(storedFolders)

	const failed = [useFailedRefresh(records), useFailedRefresh(folders)].filter(
		(list) => list !== undefined,
	)

	const address = useCollectionAddress()

	const params = useSearchParams()

	const [openId, showRecord] = useOptimistic(params.get('record'))

	// A visitor can have the link of the owner, and edits nothing.
	const canEdit = useSharedId() === undefined

	const [origin, setOrigin] = useState<ReturnType<typeof recordOrigin>>()

	// Start the viewer on the click. When Next finishes the history step, the address takes over.
	const openRecord = useCallback(
		(id: string, trigger: HTMLElement | null) => {
			setOrigin(recordOrigin(id, trigger))

			startTransition(() => {
				showRecord(id)
				address.openRecord(id)
			})
		},
		[address, showRecord],
	)

	const page = useRef<HTMLDivElement>(null)

	function retry() {
		// A successful read removes the button.
		page.current?.focus({ preventScroll: true })

		for (const list of failed) void list.refetch({ cancelRefetch: false })
	}

	const warning = failed.length > 0 && (
		<Alert severity="warning" icon={false} className="mx-6 mb-4 w-auto shrink-0">
			<Flex justify="between" align="center" gap="md">
				<span>Couldn't refresh.</span>

				<Button
					type="button"
					prefix={<Icon icon={<RotateCw />} />}
					loading={failed.some((list) => list.fetchStatus !== 'idle')}
					onClick={retry}
				>
					Retry
				</Button>
			</Flex>
		</Alert>
	)

	return (
		<>
			{/* The viewer is before the records, so the browser parses it before its first paint. */}
			{records.data.length > 0 && (
				<OpenRecord
					origin={origin?.id === openId ? origin : undefined}
					page={page}
					record={openId === null ? undefined : records.data.find((record) => record.id === openId)}
					onClose={address.closeRecord}
					editing={canEdit && params.has('edit')}
					onEditingChange={address.setEditing}
				/>
			)}

			<CollectionBody
				page={page}
				records={records.data}
				folders={folders.data}
				address={address}
				openRecord={openRecord}
				warning={warning}
			/>
		</>
	)
}

/** The box of the page, which takes the focus when a button in it goes. */
const PAGE_BOX = 'flex min-h-0 grow flex-col outline-none'

type CollectionBodyProps = {
	page: RefObject<HTMLDivElement | null>
	records: VinylRecord[]
	folders: VinylFolder[]
	openRecord: RecordWallProps['onOpen']
	address: ReturnType<typeof useCollectionAddress>
	warning: ReactNode
}

/** The records and the foot. A change of the open record leaves the sort, the filter and the wall or list in place. */
const CollectionBody = memo(function CollectionBody({
	page,
	records,
	folders,
	address,
	openRecord,
	warning,
}: CollectionBodyProps) {
	const isShared = useSharedId() !== undefined

	const { filter, recordHref, showFiltered, showAll } = address

	const { settings } = useCollectionSettings()

	const [managing, setManaging] = useState(false)

	const [filtering, setFiltering] = useState(false)

	const filterButton = useRef<HTMLButtonElement>(null)

	const grid = useRef<GridHandle>(null)

	/** The records with no filter. */
	const { records: all, emptyText } = scopeRecords(address, records, folders)

	const shown = sortRecords(filterRecords(all, filter), settings.sort)

	// The wall stays until the Grid is ready, also while its code loads. The setting changes at once.
	const inList = useDeferredValue(settings.view) === 'list'

	useKeptPlace(page, grid, shown, settings.view, inList)

	const phone = usePhoneList()

	useTracksAhead(page, shown)

	const selectionPage = JSON.stringify([address.artistId, address.folderId, filter])

	const selection = useRecordSelection(shown, selectionPage)

	const selectingOn = useRef<string | undefined>(undefined)

	useLayoutEffect(() => {
		// Return focus only when the card closes on the same page.
		if (!selection.active && selectingOn.current === selectionPage) {
			page.current?.focus({ preventScroll: true })
		}

		selectingOn.current = selection.active ? selectionPage : undefined
	}, [page, selection.active, selectionPage])

	useA11yAnnouncements(
		selection.active ? `${formatRecordCount(selection.records.length)} selected` : undefined,
	)

	const isFiltered = Object.keys(filter).length > 0

	const total = formatRecordCount(all.length)

	const result = isFiltered ? `${shown.length} of ${total}` : total

	const controls = (
		<CollectionControls
			result={result}
			filtered={isFiltered}
			onFilter={all.length === 0 && !isFiltered ? undefined : () => setFiltering(true)}
			filterButton={filterButton}
			onManageColumns={shown.length === 0 ? undefined : () => setManaging(true)}
		/>
	)

	if (records.length === 0) {
		return (
			<>
				<div ref={page} tabIndex={-1} className={PAGE_BOX}>
					{warning}

					<EmptyCollection />
				</div>

				<DiscogsNotice />
			</>
		)
	}

	return (
		<>
			<div ref={page} tabIndex={-1} className={PAGE_BOX}>
				{warning}

				<MotionRoot>
					<AnimatePresence>
						{selection.active && (
							<SelectionBar
								selection={selection}
								total={shown.length}
								inList={inList}
								onClear={selection.clear}
							/>
						)}
					</AnimatePresence>
				</MotionRoot>

				{isFiltered && (
					<FilterChips filter={filter} onFilter={showFiltered} focusAfter={filterButton} />
				)}

				{shown.length === 0 ? (
					<NoRecords
						total={all.length}
						emptyText={emptyText}
						onShowAll={() => {
							// This button goes with the text, so the focus goes to the box that stays.
							page.current?.focus()

							showAll()
						}}
						onClearFilters={() => {
							// This button goes with the filter, so the focus goes to the one that stays.
							filterButton.current?.focus()

							showFiltered({})
						}}
					/>
				) : (
					<ShownRecords
						ref={grid}
						phone={phone}
						records={shown}
						inList={inList}
						sort={settings.sort.by}
						recordHref={recordHref}
						onOpen={openRecord}
						selection={isShared ? undefined : selection}
						managing={managing}
						onManagingChange={setManaging}
					/>
				)}

				<FilterDialog
					open={filtering}
					onClose={() => setFiltering(false)}
					records={all}
					filter={filter}
					onFilter={(next) => {
						setFiltering(false)

						showFiltered(next)
					}}
				/>
			</div>

			<DiscogsNotice>{controls}</DiscogsNotice>
		</>
	)
})
