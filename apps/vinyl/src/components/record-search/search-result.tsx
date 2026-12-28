import type { ReactNode } from 'react'
import {
	CommandPaletteDescription,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteText,
} from 'ui/command-palette'
import type { RecordCover } from '../../types'
import { coverUrl } from '../../utilities/cover-url'
import { CoverArt } from '../cover-art'

/** Props of {@link SearchResult}. */
export type SearchResultProps = {
	/** The album of the catalog, or the record of the collection. */
	record: { title: string; artist: string; year?: number }
	cover?: RecordCover
	disabled?: boolean
	/** Fires when the reader picks the row. The search stays open, and shows the album. */
	onPick: () => void
	/** A mark at the end of the row. */
	children?: ReactNode
}

/** A row of the search: the cover, the title, the artist, and the year, each on its own line. */
export function SearchResult({ record, cover, disabled, onPick, children }: SearchResultProps) {
	return (
		<CommandPaletteItem disabled={disabled} closeOnAction={false} onAction={onPick}>
			<CoverArt src={cover && coverUrl(cover, 250)} className="size-14" />

			<CommandPaletteText>
				<CommandPaletteLabel>{record.title}</CommandPaletteLabel>

				<CommandPaletteDescription>{record.artist}</CommandPaletteDescription>

				{record.year && <CommandPaletteDescription>{record.year}</CommandPaletteDescription>}
			</CommandPaletteText>

			{children}
		</CommandPaletteItem>
	)
}
