'use client'

import { CircleCheck, Columns3, Ellipsis, ListChecks, ListFilter } from 'lucide-react'
import type { Ref } from 'react'
import { Button } from 'ui/button'
import { cn } from 'ui/core'
import { useA11yAnnouncements } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from 'ui/menu'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Flex } from 'ui/structure/flex'
import { usePageName } from '../../hooks/use-page-name'
import { useSharedId } from '../../hooks/use-shared-id'
import type { VinylRecord } from '../../types'
import { ALL_RECORDS } from '../../utilities/folders'
import { useCollectionSettings } from '../collection-settings'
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
	/** Fires before the user changes the view. */
	onViewChange: () => void
	/** Starts a selection of records. Leave it out while the user selects. */
	onSelect?: () => void
	/** Selects each record of the page, also while the user selects. */
	onSelectAll: () => void
	/** The id of the collection for the row that shares it. A visitor has no such row. */
	shareId?: string
	/** Opens the column manager of the Grid. Leave it out while no row shows, because the manager is a part of the Grid. */
	onManageColumns?: () => void
}

/**
 * The menu at the end of the bar: the selection of the records, and the share of
 * the collection. "Share" is last and alone, because the other rows are about the
 * records and not about the link.
 */
function ActionMenu({
	records,
	onSelect,
	onSelectAll,
	shareId,
}: Pick<CollectionBarProps, 'records' | 'onSelect' | 'onSelectAll' | 'shareId'>) {
	const page = usePageName()

	return (
		<Menu placement="bottom-end">
			<MenuTrigger>
				<Button variant="flush" aria-label="More">
					<Icon icon={<Ellipsis />} />
				</Button>
			</MenuTrigger>

			<MenuContent title={page ?? ALL_RECORDS}>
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

				{shareId && (
					<>
						<MenuSeparator />

						<ShareItem id={shareId} />
					</>
				)}
			</MenuContent>
		</Menu>
	)
}

/**
 * The bar above the records: their view, their order, and their filter. On a wide screen, the headers of the list sort
 * it, so the bar has the columns in the place of the sort. A row on a phone has
 * only the cover, the title, the artist, and the stars, so a phone has no button
 * for the columns. The bar stays under the header while the records scroll. A shared page has no menu of actions.
 */
export function CollectionBar({
	records,
	result,
	filtered,
	onFilter,
	filterButton,
	onViewChange,
	onSelect,
	onSelectAll,
	shareId,
	onManageColumns,
}: CollectionBarProps) {
	const { settings, changeSettings } = useCollectionSettings()

	const isShared = useSharedId() !== undefined

	const isList = settings.view === 'list'

	// The bar stays while the chips come and go, so it tells the result of each filter.
	useA11yAnnouncements(filtered ? result : undefined)

	return (
		<Flex
			justify="between"
			align="center"
			gap="md"
			data-view="bar"
			className={cn('sticky top-16 z-10 bg-(--surface-fill) px-6 pb-4', isList && 'max-sm:pb-3')}
		>
			<Segment
				// The pick shows a different view, so an arrow key only moves the focus.
				activation="manual"
				value={settings.view}
				onValueChange={(view) => {
					onViewChange()

					changeSettings({ view: view === 'list' ? 'list' : 'wall' })
				}}
			>
				<SegmentControl aria-label="View">
					<SegmentItem value="wall">Grid</SegmentItem>
					<SegmentItem value="list">List</SegmentItem>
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
					className={isList ? 'sm:hidden' : undefined}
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

				{isList && onManageColumns && (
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
						shareId={shareId}
					/>
				)}
			</Flex>
		</Flex>
	)
}
