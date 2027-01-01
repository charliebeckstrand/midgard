'use client'

import { Columns3, ListFilter } from 'lucide-react'
import type { Ref } from 'react'
import { Button } from 'ui/button'
import { useA11yAnnouncements } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { useCollectionSettings } from '../collection-settings'
import { SortMenu } from './sort-menu'

/** Props for {@link CollectionControls}. */
export type CollectionControlsProps = {
	/** How many records there are, in words. The live region tells it with a filter on. */
	result: string
	/** Whether a filter is on. */
	filtered: boolean
	/** Opens the filter. Leave it out while the page has no record to filter. */
	onFilter?: () => void
	filterButton: Ref<HTMLButtonElement>
	/** Opens the column manager of the Grid. Leave it out while no row shows, because the manager is a part of the Grid. */
	onManageColumns?: () => void
}

/**
 * The controls of the records in the foot of the page: their order and their filter. Each is
 * an icon. On a wide screen, the headers of the list sort it, so the columns are in the place
 * of the sort. A row on a phone has only the cover, the title, the artist, and the stars, so
 * a phone has no button for the columns.
 */
export function CollectionControls({
	result,
	filtered,
	onFilter,
	filterButton,
	onManageColumns,
}: CollectionControlsProps) {
	const { settings, changeSettings } = useCollectionSettings()

	const isList = settings.view === 'list'

	// The foot stays while the chips come and go, so it tells the result of each filter.
	useA11yAnnouncements(filtered ? result : undefined)

	return (
		<>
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
			</Button>

			{isList && onManageColumns && (
				<Button
					variant="flush"
					aria-label="Columns"
					onClick={onManageColumns}
					className="max-sm:hidden"
				>
					<Icon icon={<Columns3 />} />
				</Button>
			)}
		</>
	)
}
