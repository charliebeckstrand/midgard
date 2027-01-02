'use client'

import { AnimatePresence } from 'motion/react'
import { useSearchParams } from 'next/navigation'
import type { ReactNode, RefObject } from 'react'
import { memo, useCallback, useDeferredValue, useLayoutEffect, useRef, useState } from 'react'
import type { Seed } from 'shared/queries'
import { useA11yAnnouncements } from 'ui/hooks'
import { MotionRoot } from 'ui/primitives/motion'
import { currentSearch, useCollectionAddress } from '../../hooks/use-collection-address'
import { useFailedRefresh } from '../../hooks/use-failed-refresh'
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
import { NEWEST_FIRST, listSortKeys, sortRecords } from '../../utilities/record-sort'
import { CollectionControls } from '../collection-controls'
import { CollectionFoot } from '../collection-foot'
import { useCollectionSettings } from '../collection-settings'
import { EmptyCollection } from '../empty-collection'
import { FilterChips } from '../filter-chips'
import { FilterDialog } from '../filter-dialog'
import type { RecordWallProps } from '../record-wall'
import { SelectionBar } from '../selection-bar'
import { NoRecords } from './no-records'
import { OpenRecord, recordOrigin } from './open-record'
import { RefreshWarning } from './refresh-warning'
import { ShownRecords } from './shown-records'

/** Props for {@link Collection}. */
export type CollectionProps = {
	/** The records that the page read on the server. */
	records: Seed<VinylRecord[]>
	/** The folders that the page read on the server. */
	folders: Seed<VinylFolder[]>
}

/**
 * The page of a collection: its records as a wall or as a list, the viewer of the one that the
 * address opens, and its foot. The address can also name a folder or an artist, and a filter,
 * and then the page has only the records of that folder or artist, and only those that match.
 */
export function Collection({ records: storedRecords, folders: storedFolders }: CollectionProps) {
	const records = useRecords(storedRecords)

	const folders = useFolders(storedFolders)

	const failed = [useFailedRefresh(records), useFailedRefresh(folders)].filter(
		(list) => list !== undefined,
	)

	const address = useCollectionAddress()

	const params = useSearchParams()

	const storedId = params.get('record')

	const search = params.toString()

	// The record that the viewer shows while the address waits for it, with the search at the
	// press. A step in the history stops the browser of a phone for some frames, and the cover
	// then jumps. Thus the address takes the step only after the record is out.
	const [ahead, setAhead] = useState<{ id: string | null; search: string }>()

	const [lastSearch, setLastSearch] = useState(search)

	// A new address ends the wait, such as the step of the viewer or Back. The search at the
	// press does not: it is a step before the press, which Next finished late.
	if (lastSearch !== search) {
		setLastSearch(search)

		if (ahead?.search !== search) setAhead(undefined)
	}

	const openId = ahead ? ahead.id : storedId

	// A visitor can have the link of the owner, and edits nothing.
	const canEdit = useSharedId() === undefined

	const [origin, setOrigin] = useState<ReturnType<typeof recordOrigin>>()

	const showAhead = useCallback(
		(id: string | null) => setAhead({ id, search: currentSearch() }),
		[],
	)

	const openRecord = useCallback(
		(id: string, trigger: HTMLElement | null) => {
			setOrigin(recordOrigin(id, trigger))

			showAhead(id)
		},
		[showAhead],
	)

	/** Writes the record on view to the address, as one step that Back takes again. */
	const storeOpen = () => {
		if (openId === null || address.isOpen(openId)) return

		// A record that the reader opened while another one closed comes after that close.
		address.closeRecord()

		showAhead(openId)

		address.openRecord(openId)
	}

	/** Takes the record out of the address, only when the viewer closed it. Back took its own step. */
	const storeClose = () => {
		if (ahead?.id === null) address.closeRecord()
	}

	const page = useRef<HTMLDivElement>(null)

	const warning = failed.length > 0 && <RefreshWarning failed={failed} page={page} />

	return (
		<>
			{/* The viewer is before the records, so the browser parses it before its first paint. */}
			{(records.data.length > 0 || storedId !== null) && (
				<OpenRecord
					origin={origin?.id === openId ? origin : undefined}
					page={page}
					record={openId === null ? undefined : records.data.find((record) => record.id === openId)}
					onClose={() => showAhead(null)}
					onOpenComplete={storeOpen}
					onCloseComplete={storeClose}
					onLoadError={address.closeRecord}
					// A link in the viewer can name the page behind it, and is then no step while the cover flies.
					onLeave={() => setAhead(undefined)}
					editing={canEdit && params.has('edit')}
					onEditingChange={(editing) => {
						// The form can open before the cover lands. Back closes the form first.
						storeOpen()

						address.setEditing(editing)
					}}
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

/**
 * The box of the page, which takes the focus when a button in it goes. Its space at the top
 * holds the focus ring of the first records, which the header would cover. The header gives
 * up the same space at its bottom (`VinylHeader`).
 */
const PAGE_BOX = 'flex grow flex-col pt-1 outline-none'

/** Props for {@link CollectionBody}. */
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

	const [filtering, setFiltering] = useState(false)

	const filterButton = useRef<HTMLButtonElement>(null)

	const selectButton = useRef<HTMLButtonElement>(null)

	/** The records with no filter. */
	const { records: all, emptyText } = scopeRecords(address, records, folders)

	const sortKeys = listSortKeys(all)

	// The cookie can hold a sort that no record here has a value for, such as the condition on a shared page.
	const sort = sortKeys.includes(settings.sort.by) ? settings.sort : NEWEST_FIRST

	const shown = sortRecords(filterRecords(all, filter), sort)

	// The setting changes at once, and the page follows. `useKeptPlace` reads the place between the two.
	const inList = useDeferredValue(settings.view) === 'list'

	useKeptPlace(page, settings.view, inList)

	useTracksAhead(page, shown)

	const selectionPage = JSON.stringify([address.artistId, address.folderId, filter])

	const selection = useRecordSelection(shown, selectionPage)

	const selectingOn = useRef<string | undefined>(undefined)

	useLayoutEffect(() => {
		// Return focus only when the card closes on the same page.
		if (!selection.active && selectingOn.current === selectionPage) {
			// The button that starts the next selection. It goes with the last record.
			const next = selectButton.current ?? page.current

			next?.focus({ preventScroll: true })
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
			sort={sort}
			sortKeys={sortKeys}
			result={result}
			filtered={isFiltered}
			onFilter={all.length === 0 && !isFiltered ? undefined : () => setFiltering(true)}
			filterButton={filterButton}
			selecting={selection.active}
			onSelecting={
				isShared || shown.length === 0
					? undefined
					: (selecting) => (selecting ? selection.select([]) : selection.clear())
			}
			selectButton={selectButton}
		/>
	)

	if (records.length === 0) {
		return (
			<>
				<div ref={page} tabIndex={-1} className={PAGE_BOX}>
					{warning}

					<EmptyCollection />
				</div>

				<CollectionFoot />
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
						records={shown}
						inList={inList}
						sort={sort.by}
						recordHref={recordHref}
						onOpen={openRecord}
						selection={isShared ? undefined : selection}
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

			<CollectionFoot>{controls}</CollectionFoot>
		</>
	)
})
