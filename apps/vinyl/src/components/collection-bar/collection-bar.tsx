'use client'

import { Columns3, ListFilter } from 'lucide-react'
import type { Ref } from 'react'
import { Button } from 'ui/button'
import { useA11yAnnouncements } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useCollectionSettings } from '../collection-settings'
import { SortMenu } from './sort-menu'

/** Props for {@link CollectionBar}. */
export type CollectionBarProps = {
	/** How many records there are, in words. The chips of a filter show it in the place of the bar. */
	result: string
	/** Whether a filter is on. */
	filtered: boolean
	/** Opens the filter. */
	onFilter: () => void
	filterButton: Ref<HTMLButtonElement>
	/** Opens the column manager of the Grid. Leave it out while no row shows, because the manager is a part of the Grid. */
	onManageColumns?: () => void
}

/**
 * The bar above the records: the covers or the Grid, how many records there are,
 * their order, and their filter. On a wide screen, the headers of the Grid sort
 * it, so the bar has the columns in the place of the sort. A row on a phone has
 * only the cover, the title, the artist, and the year, so a phone has no button
 * for the columns.
 */
export function CollectionBar({
	result,
	filtered,
	onFilter,
	filterButton,
	onManageColumns,
}: CollectionBarProps) {
	const { settings, changeSettings } = useCollectionSettings()

	const isGrid = settings.view === 'grid'

	// The bar stays while the chips come and go, so it tells the result of each filter.
	useA11yAnnouncements(filtered ? result : undefined)

	return (
		<Flex justify="between" align="center" gap="md" className="px-6 pt-2 pb-4">
			<Flex align="center" gap="md">
				<Segment
					// The pick shows a different view, so an arrow key only moves the focus.
					activation="manual"
					value={settings.view}
					onValueChange={(view) => changeSettings({ view: view === 'grid' ? 'grid' : 'covers' })}
				>
					<SegmentControl aria-label="View">
						<SegmentItem value="covers">Covers</SegmentItem>
						<SegmentItem value="grid">Grid</SegmentItem>
					</SegmentControl>
				</Segment>

				{filtered || (
					<Text tone="muted" className="max-sm:hidden">
						{result}
					</Text>
				)}
			</Flex>

			<Flex align="center" gap="lg">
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
			</Flex>
		</Flex>
	)
}
