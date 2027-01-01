import type { ReactNode } from 'react'
import {
	CommandPaletteDescription,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteText,
} from 'ui/command-palette'
import type { RecordCover } from '../../types'
import { CoverArt } from '../cover-art'

/** Props of {@link SearchResult}. */
export type SearchResultProps = {
	/** The album of the catalog, or the record of the collection. */
	record: { title: string; artist: string }
	year: number | undefined
	cover?: RecordCover
	disabled?: boolean
	/** Fires when the mouse comes to the row. */
	onReach: () => void
	/** Fires when the reader picks the row. The search stays open, and shows the album. */
	onPick: (thumbnail?: HTMLImageElement) => void
	/** A mark at the end of the row. */
	children?: ReactNode
}

/** A row of the search: the cover, the title, the artist, and the year, each on its own line. */
export function SearchResult({
	record,
	year,
	cover,
	disabled,
	onReach,
	onPick,
	children,
}: SearchResultProps) {
	return (
		<CommandPaletteItem
			disabled={disabled}
			closeOnAction={false}
			onPointerEnter={onReach}
			onClick={(event) =>
				onPick(event.currentTarget.querySelector<HTMLImageElement>('img[data-cover]') ?? undefined)
			}
		>
			<CoverArt src={cover?.thumbnail} className="size-14" />

			<CommandPaletteText>
				<CommandPaletteLabel>{record.title}</CommandPaletteLabel>

				<CommandPaletteDescription>{record.artist}</CommandPaletteDescription>

				{year && <CommandPaletteDescription>{year}</CommandPaletteDescription>}
			</CommandPaletteText>

			{children}
		</CommandPaletteItem>
	)
}
