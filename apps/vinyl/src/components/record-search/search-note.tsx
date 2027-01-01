import { useEffect } from 'react'
import {
	CommandPaletteDescription,
	CommandPaletteLabel,
	CommandPaletteNote,
	CommandPaletteText,
} from 'ui/command-palette'
import { announce } from 'ui/core'

/** Props of {@link SearchNote}. */
export type SearchNoteProps = {
	/** What the search has to say. */
	title: string
	/** What the reader can do about it, or what goes on. */
	detail?: string
}

/**
 * A row that tells the state of the search. It is no command, so the highlight
 * skips it, and a live region speaks its text.
 */
export function SearchNote({ title, detail }: SearchNoteProps) {
	const message = detail ? `${title} ${detail}` : title

	// A note can replace the results, so its first message also needs an announcement.
	useEffect(() => announce(message), [message])

	return (
		<CommandPaletteNote>
			<CommandPaletteText>
				<CommandPaletteLabel>{title}</CommandPaletteLabel>

				{detail && <CommandPaletteDescription>{detail}</CommandPaletteDescription>}
			</CommandPaletteText>
		</CommandPaletteNote>
	)
}
