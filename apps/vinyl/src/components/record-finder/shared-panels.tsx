'use client'

import { useHeldRecords } from '../../queries/records-queries'
import { AlbumViewer } from '../album-viewer'
import { LibrarySearch } from '../record-search'
import type { FinderSearch } from './context'
import type { FinderPanelsProps } from './finder-panels'

/** The finder of a shared page: the search of the collection. It has no scanner and no way to add a record. */
export function FinderPanels({
	view,
	onViewChange,
	search,
	onSearchChange,
	onSearch,
}: FinderPanelsProps) {
	const record = useHeldRecords()?.find(({ id }) => id === search.recordId)

	const change = (next: Partial<FinderSearch>) => onSearchChange((prev) => ({ ...prev, ...next }))

	return (
		<>
			<LibrarySearch
				open={view === 'search'}
				onOpenChange={(open) => (open ? onSearch() : onViewChange(null))}
				query={search.query}
				onQueryChange={(query) => change({ query })}
				onPickRecord={(recordId, thumbnail) => change({ recordId, thumbnail })}
			/>
			<AlbumViewer
				record={view === 'search' ? record : undefined}
				origin={{ thumbnail: search.thumbnail }}
				onClose={() => change({ recordId: undefined, thumbnail: undefined })}
				onLeave={() => onViewChange(null)}
			/>
		</>
	)
}
