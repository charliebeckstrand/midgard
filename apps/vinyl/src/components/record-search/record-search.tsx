'use client'

import { Globe, Library, ScanBarcode } from 'lucide-react'
import { CommandPalette } from 'ui/command-palette'
import { useTimeout } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { IconButton } from 'ui/icon-button'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import type { Album } from '../../types'
import { CatalogRows } from './catalog-rows'
import { LibraryRows } from './library-rows'
import { SEARCH_PANEL } from './search-panel'
import { useSearchAhead } from './use-search-ahead'

/** How long the reader stops typing before the search asks the catalog, in milliseconds. Discogs takes 60 requests in a minute, and a search is two or more of them. */
const SETTLE_MS = 400

/** The inline padding of a switch of the scope. It is the block padding of the switch, so a switch with an icon alone is square. */
const SQUARE = 'density-px-[0.5,1,1.5,2,2.5]'

/** Where the search looks: in every record of the catalog, or in the collection of the user. */
export type SearchScope = 'all' | 'library'

/** Props for {@link RecordSearch}. */
export type RecordSearchProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	scope: SearchScope
	onScopeChange: (scope: SearchScope) => void
	/** The text in the field. */
	query: string
	onQueryChange: (query: string) => void
	/** The text for the catalog: what the field had when the reader last stopped typing. */
	asked: string
	/** Fires when the reader stops typing, with the text to ask the catalog for. */
	onAsk: (text: string) => void
	/** Fires when the reader picks an album of the catalog. */
	onPick: (album: Album, thumbnail?: HTMLImageElement) => void
	/** Fires with the id of the record of the collection that the reader picks. */
	onPickRecord: (id: string, thumbnail?: HTMLImageElement) => void
	/** Fires when the reader presses the scanner in the field. The search then closes. */
	onScan: () => void
}

/**
 * The search, by title, artist, barcode, or catalog number. It looks in every
 * vinyl record, or in the collection. A pick opens over the results. The
 * button in the field scans a barcode in place of text, for a search of every record. The text
 * stays when the reader changes the scope.
 */
export function RecordSearch({
	open,
	onOpenChange,
	scope,
	onScopeChange,
	query,
	onQueryChange,
	asked,
	onAsk,
	onPick,
	onPickRecord,
	onScan,
}: RecordSearchProps) {
	const settle = useTimeout()

	const reach = useSearchAhead(scope === 'all' ? asked : undefined)

	const change = (next: string) => {
		onQueryChange(next)

		settle.set(() => onAsk(next.trim()), SETTLE_MS)
	}

	const changeScope = (next: SearchScope) => {
		onScopeChange(next)

		settle.clear()

		// A change of the switch is the end of the text, so the catalog does not wait for it.
		onAsk(query.trim())
	}

	return (
		<CommandPalette
			open={open}
			onOpenChange={onOpenChange}
			{...SEARCH_PANEL}
			query={query}
			onQueryChange={change}
			onActiveChange={reach}
			clearable
			placeholder={scope === 'all' ? 'Search' : 'Search collection'}
			suffix={
				scope === 'all' && (
					<IconButton aria-label="Scan a barcode" tooltip icon={<ScanBarcode />} onClick={onScan} />
				)
			}
			actions={
				<Segment
					value={scope}
					onValueChange={(next) => changeScope(next === 'library' ? 'library' : 'all')}
				>
					<SegmentControl aria-label="Where to search">
						<SegmentItem value="all" aria-label="Everywhere" className={SQUARE}>
							<Icon icon={<Globe />} />
						</SegmentItem>

						<SegmentItem value="library" aria-label="Your collection" className={SQUARE}>
							<Icon icon={<Library />} />
						</SegmentItem>
					</SegmentControl>
				</Segment>
			}
		>
			{scope === 'all' ? (
				<CatalogRows query={query} asked={asked} onPick={onPick} onReach={reach} />
			) : (
				<LibraryRows onPick={onPickRecord} onReach={reach} onSearchAll={() => changeScope('all')} />
			)}
		</CommandPalette>
	)
}
