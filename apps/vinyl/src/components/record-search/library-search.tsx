'use client'

import { CommandPalette } from 'ui/command-palette'
import { LibraryRows } from './library-rows'
import type { RecordSearchProps } from './record-search'
import { SEARCH_LOADING } from './search-loading'
import { useSearchAhead } from './use-search-ahead'
import { useSettledText } from './use-settled-text'

/** Props for {@link LibrarySearch}. */
export type LibrarySearchProps = Pick<
	RecordSearchProps,
	'open' | 'onOpenChange' | 'query' | 'onQueryChange' | 'asked' | 'onAsk' | 'onPickRecord'
>

/** The search of a shared page. It looks only in the collection on the page, because the catalog is for a user who adds records. */
export function LibrarySearch({
	onQueryChange,
	asked,
	onAsk,
	onPickRecord,
	...props
}: LibrarySearchProps) {
	const reach = useSearchAhead()

	const text = useSettledText(props.open, 'library', onAsk)

	const change = (next: string) => {
		onQueryChange(next)

		text.change(next)
	}

	return (
		<CommandPalette
			{...props}
			onQueryChange={change}
			height="fit"
			onActiveChange={reach}
			loading={props.query.trim() !== asked && SEARCH_LOADING}
			clearable
			placeholder="Search"
		>
			<LibraryRows query={props.query} asked={asked} onPick={onPickRecord} onReach={reach} />
		</CommandPalette>
	)
}
