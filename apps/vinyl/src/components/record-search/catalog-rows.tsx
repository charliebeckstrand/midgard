'use client'

import { Library, Pencil, ScanBarcode } from 'lucide-react'
import type { ReactNode } from 'react'
import { CommandPaletteItem, CommandPaletteLabel } from 'ui/command-palette'
import { Icon } from 'ui/icon'
import { useAlbumSearch } from '../../queries/catalog-queries'
import { useHeldRecords } from '../../queries/records-queries'
import type { Album } from '../../types'
import { readBarcode } from '../../utilities/catalog-query'
import { LoadingGrid } from '../loading-grid'
import { SearchNote } from './search-note'
import { SearchResult } from './search-result'

/** Props of {@link ScanItem}. */
type ScanItemProps = { disabled?: boolean; onScan: () => void; children: ReactNode }

/** The row that opens the scanner. */
function ScanItem({ disabled, onScan, children }: ScanItemProps) {
	return (
		<CommandPaletteItem disabled={disabled} onAction={onScan}>
			<Icon icon={<ScanBarcode />} />

			<CommandPaletteLabel>{children}</CommandPaletteLabel>
		</CommandPaletteItem>
	)
}

/** The row that opens the form of a record that the catalog does not have. It is the last row. */
function HandItem({ disabled, onAddByHand }: { disabled?: boolean; onAddByHand: () => void }) {
	return (
		<CommandPaletteItem disabled={disabled} onAction={onAddByHand}>
			<Icon icon={<Pencil />} />

			<CommandPaletteLabel>Add by hand</CommandPaletteLabel>
		</CommandPaletteItem>
	)
}

/** Props of {@link CatalogRows}. */
export type CatalogRowsProps = {
	/** The text in the field. */
	query: string
	/** The text that the catalog gets. */
	asked: string
	/** Fires when the reader picks an album. */
	onPick: (album: Album) => void
	/** Fires when the reader picks the scanner. */
	onScan: () => void
	/** Fires when the reader wants to write a record that the catalog does not have. */
	onAddByHand: () => void
}

/** The rows of a search of the catalog: its albums, or the row that tells why there are none. */
function AlbumRows({ query, asked, onPick, onScan, onAddByHand }: CatalogRowsProps) {
	const search = useAlbumSearch(asked)

	const owned = new Set(useHeldRecords()?.map((record) => record.releaseGroupId))

	const typing = query.trim() !== asked

	// The rows of the last text stay in place, so the list does not jump at each
	// word. They take no press, because Enter would act on the last text.
	const stale = typing || search.isPlaceholderData

	if (search.failureCount > 0) {
		return (
			<>
				<SearchNote
					title="MusicBrainz is busy."
					detail={search.isError ? 'Try again later.' : 'Trying again in a few seconds.'}
				/>

				<HandItem disabled={typing} onAddByHand={onAddByHand} />
			</>
		)
	}

	// No row takes a press yet, because Enter would open the form before the albums come.
	if (search.data === undefined) {
		return (
			<SearchNote title="Searching">
				<LoadingGrid label="Searching" />
			</SearchNote>
		)
	}

	const albums = search.data

	if (albums.length > 0) {
		return (
			<>
				{albums.map((album) => (
					<SearchResult
						key={album.id}
						record={album}
						cover={{ kind: 'release-group', id: album.id }}
						disabled={stale}
						onPick={() => onPick(album)}
					>
						{owned.has(album.id) && <Icon icon={<Library />} label="In your collection" />}
					</SearchResult>
				))}

				<HandItem disabled={stale} onAddByHand={onAddByHand} />
			</>
		)
	}

	if (readBarcode(asked) === null) {
		return (
			<>
				<SearchNote title="No records found." detail="Try fewer words, or the spine number." />

				<ScanItem disabled={stale} onScan={onScan}>
					Scan a barcode
				</ScanItem>

				<HandItem disabled={stale} onAddByHand={onAddByHand} />
			</>
		)
	}

	return (
		<>
			<SearchNote
				title="No record has this barcode."
				detail="Try the spine number, or the title."
			/>

			<ScanItem disabled={stale} onScan={onScan}>
				Scan again
			</ScanItem>

			<HandItem disabled={stale} onAddByHand={onAddByHand} />
		</>
	)
}

/** What the search shows for the catalog: the scanner and the form until the reader types, and then the albums. */
export function CatalogRows(props: CatalogRowsProps) {
	if (props.query.trim() === '') {
		return (
			<>
				<ScanItem onScan={props.onScan}>Scan a barcode</ScanItem>

				<HandItem onAddByHand={props.onAddByHand} />
			</>
		)
	}

	return <AlbumRows {...props} />
}
