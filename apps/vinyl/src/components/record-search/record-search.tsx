'use client'

import { Library, ScanBarcode } from 'lucide-react'
import type { ReactNode } from 'react'
import {
	CommandPalette,
	CommandPaletteDescription,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteText,
} from 'ui/command-palette'
import { useA11yAnnouncements, useTimeout } from 'ui/hooks'
import { Icon } from 'ui/icon'
import { Loading } from 'ui/loading'
import { useAlbumSearch } from '../../queries/catalog-queries'
import { useHeldRecords } from '../../queries/records-queries'
import type { Album } from '../../types'
import { readBarcode } from '../../utilities/catalog-query'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'

/** How long the reader stops typing before the search asks the catalog, in milliseconds. MusicBrainz takes one search each second, not one for each key. */
const SETTLE_MS = 400

/** Props of {@link Note}. */
type NoteProps = {
	/** What the search has to say. */
	title: string
	/** What the reader can do about it, or what goes on. */
	detail?: string
	children?: ReactNode
}

/**
 * A row that tells the state of the search. It is no command, so the highlight
 * skips it, and a live region speaks its text.
 */
function Note({ title, detail, children }: NoteProps) {
	useA11yAnnouncements([title, detail].filter(Boolean).join(' '))

	return (
		<CommandPaletteItem disabled className="disabled:opacity-100 data-disabled:opacity-100">
			{children ?? (
				<CommandPaletteText>
					<CommandPaletteLabel>{title}</CommandPaletteLabel>

					{detail && <CommandPaletteDescription>{detail}</CommandPaletteDescription>}
				</CommandPaletteText>
			)}
		</CommandPaletteItem>
	)
}

/** The row that opens the scanner. */
function ScanItem({ children, onScan }: { children: ReactNode; onScan: () => void }) {
	return (
		<CommandPaletteItem onAction={onScan}>
			<Icon icon={<ScanBarcode />} />

			<CommandPaletteLabel>{children}</CommandPaletteLabel>
		</CommandPaletteItem>
	)
}

/** Props of {@link SearchRows}. */
type SearchRowsProps = Pick<RecordSearchProps, 'onPick' | 'onScan'> & {
	/** The text that the catalog gets. */
	asked: string
	/** Whether the reader typed more since `asked`. */
	typing: boolean
}

/** The rows of a search: its albums, or the one row that tells why there are none. */
function SearchRows({ asked, typing, onPick, onScan }: SearchRowsProps) {
	const search = useAlbumSearch(asked)

	const owned = new Set(useHeldRecords()?.map((record) => record.releaseGroupId))

	if (search.failureCount > 0) {
		return (
			<Note
				title="MusicBrainz is busy."
				detail={search.isError ? 'Try again later.' : 'Trying again in a few seconds.'}
			/>
		)
	}

	if (search.data === undefined) {
		return (
			<Note title="Searching">
				<Loading variant="dots" label="Searching" />
			</Note>
		)
	}

	const albums = search.data

	// The albums of the last text stay in place, so the list does not jump at each
	// word. They take no press, because Enter would open an album of the last text.
	const stale = typing || search.isPlaceholderData

	if (albums.length > 0) {
		return albums.map((album) => (
			<CommandPaletteItem key={album.id} disabled={stale} onAction={() => onPick(album)}>
				<CoverArt
					src={coverUrl({ kind: 'release-group', id: album.id }, 250)}
					className="size-14"
				/>

				<CommandPaletteText>
					<CommandPaletteLabel>{album.title}</CommandPaletteLabel>

					<CommandPaletteDescription>{album.artist}</CommandPaletteDescription>

					{album.year && <CommandPaletteDescription>{album.year}</CommandPaletteDescription>}
				</CommandPaletteText>

				{owned.has(album.id) && <Icon icon={<Library />} label="In your collection" />}
			</CommandPaletteItem>
		))
	}

	if (readBarcode(asked) === null) {
		return (
			<>
				<Note title="No records found." detail="Try fewer words, or the spine number." />

				<ScanItem onScan={onScan}>Scan a barcode</ScanItem>
			</>
		)
	}

	return (
		<>
			<Note title="No record has this barcode." detail="Try the spine number, or the title." />

			<ScanItem onScan={onScan}>Scan again</ScanItem>
		</>
	)
}

/** Props for {@link RecordSearch}. */
export type RecordSearchProps = {
	open: boolean
	onOpenChange: (open: boolean) => void
	/** The text in the field. */
	query: string
	onQueryChange: (query: string) => void
	/** The text that the search last asked the catalog for. */
	asked: string
	/** Fires when the reader stops typing, with the text to ask the catalog for. */
	onAsk: (text: string) => void
	/** Fires when the reader picks an album. The search then closes. */
	onPick: (album: Album) => void
	/** Fires when the reader picks the scanner. The search then closes. */
	onScan: () => void
}

/**
 * The search of every vinyl record, by title, artist, barcode, or catalog
 * number. It lists albums, and a pick opens the album.
 */
export function RecordSearch({
	open,
	onOpenChange,
	query,
	onQueryChange,
	asked,
	onAsk,
	onPick,
	onScan,
}: RecordSearchProps) {
	const settle = useTimeout()

	const change = (next: string) => {
		onQueryChange(next)

		settle.set(() => onAsk(next.trim()), SETTLE_MS)
	}

	return (
		<CommandPalette
			open={open}
			onOpenChange={onOpenChange}
			query={query}
			onQueryChange={change}
			placeholder="Search"
		>
			{query.trim() === '' ? (
				<ScanItem onScan={onScan}>Scan a barcode</ScanItem>
			) : (
				<SearchRows asked={asked} typing={query.trim() !== asked} onPick={onPick} onScan={onScan} />
			)}
		</CommandPalette>
	)
}
