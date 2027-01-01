'use client'

import { Library, RotateCw, ScanBarcode } from 'lucide-react'
import type { ReactNode } from 'react'
import { CommandPaletteItem, CommandPaletteLabel, CommandPaletteNote } from 'ui/command-palette'
import { Icon } from 'ui/icon'
import { useAlbumSearch } from '../../queries/catalog-queries'
import { useHeldRecords } from '../../queries/records-queries'
import type { Album } from '../../types'
import { readBarcode } from '../../utilities/read-barcode'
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

/** Props of {@link CatalogRows}. */
export type CatalogRowsProps = {
	/** The text in the field. */
	query: string
	/** The text that the catalog gets. */
	asked: string
	/** Fires when the reader picks an album. */
	onPick: (album: Album, thumbnail?: HTMLImageElement) => void
	/** Fires when the reader picks the scanner. */
	onScan: () => void
}

/** The rows of a search of the catalog: its albums, or the row that tells why there are none. */
function AlbumRows({ query, asked, onPick, onScan }: CatalogRowsProps) {
	const search = useAlbumSearch(asked)

	const owned = new Set(useHeldRecords()?.map((record) => record.albumId))

	// The rows of the last text stay in place, so the list does not jump at each
	// word. They take no press, because Enter would act on the last text.
	const stale = query.trim() !== asked || search.isPlaceholderData

	if (search.isError) {
		return (
			<>
				<SearchNote title="Couldn't search Discogs." />

				<CommandPaletteItem
					disabled={stale}
					closeOnAction={false}
					onAction={() => void search.refetch()}
				>
					<Icon icon={<RotateCw />} />

					<CommandPaletteLabel>Retry</CommandPaletteLabel>
				</CommandPaletteItem>
			</>
		)
	}

	if (search.failureCount > 0) {
		return <SearchNote title="Discogs is busy." detail="Trying again in a few seconds." />
	}

	// After a failure, the rows of the last text are already gone, so a retry does not bring them back.
	if (search.data === undefined || (search.isPlaceholderData && search.errorUpdateCount > 0)) {
		return (
			<CommandPaletteNote>
				<LoadingGrid label="Searching" />
			</CommandPaletteNote>
		)
	}

	const albums = search.data

	if (albums.length > 0) {
		return albums.map((album) => (
			<SearchResult
				key={album.id}
				record={album}
				year={album.year}
				cover={album.cover}
				disabled={stale}
				onPick={(thumbnail) => onPick(album, thumbnail)}
			>
				{owned.has(album.id) && <Icon icon={<Library />} label="In your collection" />}
			</SearchResult>
		))
	}

	if (readBarcode(asked) === null) {
		return (
			<>
				<SearchNote title="No records found." detail="Try fewer words, or the spine number." />

				<ScanItem disabled={stale} onScan={onScan}>
					Scan a barcode
				</ScanItem>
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
		</>
	)
}

/** What the search shows for the catalog: the scanner until the reader types, and then the albums. */
export function CatalogRows(props: CatalogRowsProps) {
	if (props.query.trim() === '') {
		return <ScanItem onScan={props.onScan}>Scan a barcode</ScanItem>
	}

	return <AlbumRows {...props} />
}
