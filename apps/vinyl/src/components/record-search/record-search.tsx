'use client'

import { Globe, Library, Pencil } from 'lucide-react'
import { Button } from 'ui/button'
import { CommandPalette } from 'ui/command-palette'
import { useTimeout } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Segment, SegmentControl, SegmentItem } from 'ui/segment'
import type { Album } from '../../types'
import { CatalogRows } from './catalog-rows'
import { LibraryRows } from './library-rows'

/** How long the reader stops typing before the search asks the catalog, in milliseconds. MusicBrainz takes one search each second, not one for each key. */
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
	/** Fires when the reader picks an album. The search then closes. */
	onPick: (album: Album) => void
	/** Fires with the id of the record of the collection that the reader picks. The search then closes. */
	onPickRecord: (id: string) => void
	/** Fires when the reader picks the scanner. The search then closes. */
	onScan: () => void
	/** Fires when the reader wants to write a record that the catalog does not have. */
	onAddByHand: () => void
}

/**
 * The search, by title, artist, barcode, or catalog number. It looks in every
 * vinyl record, where a pick opens an album, or in the collection, where a pick
 * opens a record. The text stays when the reader changes the scope.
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
	onAddByHand,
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
			query={query}
			onQueryChange={change}
			placeholder={scope === 'all' ? 'Search' : 'Search library'}
			actions={
				<Segment
					value={scope}
					onValueChange={(next) => changeScope(next === 'library' ? 'library' : 'all')}
				>
					<SegmentControl aria-label="Where to search">
						<SegmentItem value="all" aria-label="All records">
							<Icon icon={<Globe />} />
						</SegmentItem>

						<SegmentItem value="library" aria-label="Your library">
							<Icon icon={<Library />} />
						</SegmentItem>
					</SegmentControl>
				</Segment>
			}
			footer={
				scope === 'all' && (
					<Button variant="plain" onClick={onAddByHand}>
						<Icon icon={<Pencil />} />
						Add by hand
					</Button>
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
