'use client'

import { CircleCheck, Columns3, ListChecks, ListFilter, RotateCcw, Upload } from 'lucide-react'
import type { Ref } from 'react'
import { Button } from 'ui/button'
import { useA11yAnnouncements } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { MenuItem, MenuLabel, MenuSeparator } from 'ui/menu'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Flex } from 'ui/structure/flex'
import { usePageName } from '../../hooks/use-page-name'
import { useSharedId } from '../../hooks/use-shared-id'
import type { Sharing, VinylRecord } from '../../types'
import { ALL_RECORDS } from '../../utilities/folders'
import { useCollectionSettings } from '../collection-settings'
import { useImportPress, useRestorePress } from '../import-dialog'
import { RecordsMenu } from '../records-menu'
import { ShareItem } from './share-item'
import { SortMenu } from './sort-menu'

/** Props for {@link CollectionBar}. */
export type CollectionBarProps = {
	/** The records of the page, in their order. */
	records: readonly VinylRecord[]
	/** How many records there are, in words. The live region tells it with a filter on. */
	result: string
	/** Whether a filter is on. */
	filtered: boolean
	/** Opens the filter. Leave it out while the page has no record to filter. */
	onFilter?: () => void
	filterButton: Ref<HTMLButtonElement>
	/** Starts a selection of records. Leave it out while the user selects. */
	onSelect?: () => void
	/** Selects each record of the page, also while the user selects. */
	onSelectAll: () => void
	/** How others reach the collection. Only a public one has the row that shares it. */
	sharing?: Sharing
	/** Opens the column manager of the Grid. Leave it out while no row shows, because the manager is a part of the Grid. */
	onManageColumns?: () => void
}

/**
 * The menu at the end of the bar: the selection, the import, the restore, and
 * the exports of the records, and the share of the collection. "Share" is last
 * and alone, because each other row is about the records and not about the link.
 */
function ActionMenu({
	records,
	onSelect,
	onSelectAll,
	sharing,
}: Pick<CollectionBarProps, 'records' | 'onSelect' | 'onSelectAll' | 'sharing'>) {
	const page = usePageName()

	const importPress = useImportPress()

	const restorePress = useRestorePress()

	return (
		<RecordsMenu
			title={page ?? ALL_RECORDS}
			records={records}
			after={
				sharing?.isPublic && (
					<>
						<MenuSeparator />

						<ShareItem id={sharing.id} />
					</>
				)
			}
		>
			{onSelect && (
				<MenuItem disabled={records.length === 0} onAction={onSelect}>
					<Icon icon={<CircleCheck />} />
					<MenuLabel>Select</MenuLabel>
				</MenuItem>
			)}

			<MenuItem disabled={records.length === 0} onAction={onSelectAll}>
				<Icon icon={<ListChecks />} />
				<MenuLabel>Select all ({records.length})</MenuLabel>
			</MenuItem>

			<MenuSeparator />

			<MenuItem
				onPointerEnter={importPress.onPointerEnter}
				onFocus={importPress.onFocus}
				onAction={importPress.onClick}
			>
				<Icon icon={<Upload />} />
				<MenuLabel>Import</MenuLabel>
			</MenuItem>

			<MenuItem
				onPointerEnter={restorePress.onPointerEnter}
				onFocus={restorePress.onFocus}
				onAction={restorePress.onClick}
			>
				<Icon icon={<RotateCcw />} />
				<MenuLabel>Restore</MenuLabel>
			</MenuItem>

			<MenuSeparator />
		</RecordsMenu>
	)
}

/**
 * The bar above the records: the covers or the Grid, their order, and their filter. On a wide screen, the headers of the Grid sort
 * it, so the bar has the columns in the place of the sort. A row on a phone has
 * only the cover, the title, the artist, and the stars, so a phone has no button
 * for the columns. The bar stays under the header while the covers scroll. A shared page has no menu of actions.
 */
export function CollectionBar({
	records,
	result,
	filtered,
	onFilter,
	filterButton,
	onSelect,
	onSelectAll,
	sharing,
	onManageColumns,
}: CollectionBarProps) {
	const { settings, changeSettings } = useCollectionSettings()

	const isShared = useSharedId() !== undefined

	const isGrid = settings.view === 'grid'

	// The bar stays while the chips come and go, so it tells the result of each filter.
	useA11yAnnouncements(filtered ? result : undefined)

	return (
		<Flex
			justify="between"
			align="center"
			gap="md"
			className="sticky top-16 z-10 bg-(--surface-fill) px-6 pt-2 pb-4"
		>
			<Segment
				// The pick shows a different view, so an arrow key only moves the focus.
				activation="manual"
				value={settings.view}
				onValueChange={(view) => changeSettings({ view: view === 'grid' ? 'grid' : 'covers' })}
			>
				<SegmentControl aria-label="View">
					<SegmentItem value="covers">Covers</SegmentItem>
					<SegmentItem value="grid">List</SegmentItem>
				</SegmentControl>
			</Segment>

			<Flex
				align="center"
				gap="lg"
				className="density-set-[0.5,1,1.5,2,2.5]/[--touch-target-gap-x]"
			>
				<SortMenu
					sort={settings.sort}
					onSort={(sort) => changeSettings({ sort })}
					className={isGrid ? 'sm:hidden' : undefined}
				/>

				<Button
					ref={filterButton}
					variant="flush"
					color={filtered ? 'blue' : undefined}
					aria-label={filtered ? 'Filter, on' : 'Filter'}
					disabled={onFilter === undefined}
					onClick={onFilter}
				>
					<Icon icon={<ListFilter />} />

					<span className="max-sm:hidden">Filter</span>
				</Button>

				{isGrid && onManageColumns && (
					<Button variant="flush" onClick={onManageColumns} className="max-sm:hidden">
						<Icon icon={<Columns3 />} />
						Columns
					</Button>
				)}

				{!isShared && (
					<ActionMenu
						records={records}
						onSelect={onSelect}
						onSelectAll={onSelectAll}
						sharing={sharing}
					/>
				)}
			</Flex>
		</Flex>
	)
}
