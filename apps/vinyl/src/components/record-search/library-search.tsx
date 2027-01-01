'use client'

import { CommandPalette } from 'ui/command-palette'
import { LibraryRows } from './library-rows'
import type { RecordSearchProps } from './record-search'
import { SEARCH_PANEL } from './search-panel'
import { useSearchAhead } from './use-search-ahead'

/** Props for {@link LibrarySearch}. */
export type LibrarySearchProps = Pick<
	RecordSearchProps,
	'open' | 'onOpenChange' | 'query' | 'onQueryChange' | 'onPickRecord'
>

/** The search of a shared page. It looks only in the collection on the page, because the catalog is for a user who adds records. */
export function LibrarySearch({ onPickRecord, ...props }: LibrarySearchProps) {
	const reach = useSearchAhead()

	return (
		<CommandPalette
			{...props}
			{...SEARCH_PANEL}
			onActiveChange={reach}
			clearable
			placeholder="Search"
		>
			<LibraryRows onPick={onPickRecord} onReach={reach} />
		</CommandPalette>
	)
}
