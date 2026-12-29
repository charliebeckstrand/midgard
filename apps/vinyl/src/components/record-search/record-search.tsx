'use client'

import { Globe, Library } from 'lucide-react'
import type { ReactNode } from 'react'
import { CommandPalette } from 'ui/command-palette'
import { useTimeout } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import type { Album } from '../../types'
import { DiscogsCredit } from '../discogs-credit'
import { CatalogRows } from './catalog-rows'
import { LibraryRows } from './library-rows'
import { SEARCH_PANEL } from './search-panel'

/** How long the reader stops typing before the search asks the catalog, in milliseconds. Discogs takes 60 requests in a minute, and a search is two or more of them. */
const SETTLE_MS = 400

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
	onPick: (album: Album) => void
	/** Fires with the id of the record of the collection that the reader picks. */
	onPickRecord: (id: string) => void
	/** Fires when the reader picks the scanner. The search then closes. */
	onScan: () => void
	/** What the reader picked, in the place of the results. */
	page: ReactNode
}

/**
 * The search, by title, artist, barcode, or catalog number. It looks in every
 * vinyl record, or in the collection. A pick shows in the place of the results,
 * and the way back leads to them. The text stays when the reader changes the scope.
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
	page,
}: RecordSearchProps) {
	const settle = useTimeout()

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
			page={page}
			query={query}
			onQueryChange={change}
			placeholder={scope === 'all' ? 'Search' : 'Search collection'}
			actions={
				<Segment
					value={scope}
					onValueChange={(next) => changeScope(next === 'library' ? 'library' : 'all')}
				>
					<SegmentControl aria-label="Where to search">
						<SegmentItem value="all" aria-label="Everywhere">
							<Icon icon={<Globe />} />
						</SegmentItem>

						<SegmentItem value="library" aria-label="Your collection">
							<Icon icon={<Library />} />
						</SegmentItem>
					</SegmentControl>
				</Segment>
			}
			footer={
				scope === 'all' &&
				asked !== '' && (
					<DiscogsCredit path={`search/?${new URLSearchParams({ q: asked, type: 'all' })}`} />
				)
			}
		>
			{scope === 'all' ? (
				<CatalogRows query={query} asked={asked} onPick={onPick} onScan={onScan} />
			) : (
				<LibraryRows onPick={onPickRecord} onSearchAll={() => changeScope('all')} />
			)}
		</CommandPalette>
	)
}
