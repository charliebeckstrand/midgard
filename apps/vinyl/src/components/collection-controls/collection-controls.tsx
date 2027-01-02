'use client'

import { CircleCheck, ListFilter } from 'lucide-react'
import type { Ref } from 'react'
import { useA11yAnnouncements } from 'ui/hooks'
import { IconButton } from 'ui/icon-button'
import { useCollectionSettings } from '../collection-settings'
import type { SortMenuProps } from './sort-menu'
import { SortMenu } from './sort-menu'

/** Props for {@link CollectionControls}. */
export type CollectionControlsProps = Pick<SortMenuProps, 'sort' | 'sortKeys'> & {
	/** How many records there are, in words. The live region tells it with a filter on. */
	result: string
	/** Whether a filter is on. */
	filtered: boolean
	/** Opens the filter. Leave it out while the page has no record to filter. */
	onFilter?: () => void
	filterButton: Ref<HTMLButtonElement>
	/** The user selects records. */
	selecting: boolean
	/** Starts the selection, or ends it. A shared page has none, because its reader changes nothing. */
	onSelecting?: (selecting: boolean) => void
	selectButton: Ref<HTMLButtonElement>
}

/** The controls of the records in the foot of the page: the selection, their order, and their filter. Each is an icon. */
export function CollectionControls({
	sort,
	sortKeys,
	result,
	filtered,
	onFilter,
	filterButton,
	selecting,
	onSelecting,
	selectButton,
}: CollectionControlsProps) {
	const { changeSettings } = useCollectionSettings()

	// The foot stays while the chips come and go, so it tells the result of each filter.
	useA11yAnnouncements(filtered ? result : undefined)

	return (
		<>
			{onSelecting && (
				<IconButton
					ref={selectButton}
					variant="flush"
					icon={CircleCheck}
					color={selecting ? 'blue' : undefined}
					aria-label="Select"
					pressed={selecting}
					onPressedChange={onSelecting}
				/>
			)}

			<SortMenu sort={sort} sortKeys={sortKeys} onSort={(next) => changeSettings({ sort: next })} />

			<IconButton
				ref={filterButton}
				variant="flush"
				icon={ListFilter}
				color={filtered ? 'blue' : undefined}
				aria-label={filtered ? 'Filter, on' : 'Filter'}
				disabled={onFilter === undefined}
				onClick={onFilter}
			/>
		</>
	)
}
