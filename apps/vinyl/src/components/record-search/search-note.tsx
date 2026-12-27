import type { ReactNode } from 'react'
import {
	CommandPaletteDescription,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteText,
} from 'ui/command-palette'
import { useA11yAnnouncements } from 'ui/hooks'

/** Props of {@link SearchNote}. */
export type SearchNoteProps = {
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
export function SearchNote({ title, detail, children }: SearchNoteProps) {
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
