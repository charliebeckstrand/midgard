'use client'

import { useCollectionAddress } from '../../hooks/use-collection-address'
import { LibrarySearch } from '../record-search'
import type { FinderPanelsProps } from './finder-panels'

/** The finder of a shared page: the search of the collection. It has no scanner and no way to add a record. */
export function FinderPanels({
	view,
	onViewChange,
	search,
	onSearchChange,
	onSearch,
}: FinderPanelsProps) {
	const { openRecord } = useCollectionAddress()

	return (
		<LibrarySearch
			open={view === 'search'}
			onOpenChange={(open) => (open ? onSearch() : onViewChange(null))}
			query={search.query}
			onQueryChange={(query) => onSearchChange((prev) => ({ ...prev, query }))}
			onPickRecord={openRecord}
		/>
	)
}
