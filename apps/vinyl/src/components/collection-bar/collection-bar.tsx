'use client'

import { Columns3 } from 'lucide-react'
import { Button } from 'ui/button'
import { Icon } from 'ui/icon'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import { Flex } from 'ui/structure/flex'
import { Text } from 'ui/text'
import { useCollectionSettings } from '../collection-settings'
import { SortMenu } from './sort-menu'

/** Props for {@link CollectionBar}. */
export type CollectionBarProps = {
	/** How many records show. */
	count: number
	/** Opens the column manager of the Grid. */
	onManageColumns: () => void
}

/**
 * The bar above the records: the covers or the Grid, how many records there are,
 * and their order. On a wide screen, the headers of the Grid sort it, so the bar
 * has the columns in the place of the sort. A row on a phone has only the cover,
 * the title, the artist, and the year, so a phone has no button for the columns.
 */
export function CollectionBar({ count, onManageColumns }: CollectionBarProps) {
	const { settings, changeSettings } = useCollectionSettings()

	const isGrid = settings.view === 'grid'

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

				<Text tone="muted" className="max-sm:hidden">
					{count === 1 ? '1 record' : `${count} records`}
				</Text>
			</Flex>

			<Flex align="center" gap="sm">
				<SortMenu
					sort={settings.sort}
					onSort={(sort) => changeSettings({ sort })}
					className={isGrid ? 'sm:hidden' : undefined}
				/>

				{isGrid && (
					<Button variant="flush" onClick={onManageColumns} className="max-sm:hidden">
						<Icon icon={<Columns3 />} />
						Columns
					</Button>
				)}
			</Flex>
		</Flex>
	)
}
