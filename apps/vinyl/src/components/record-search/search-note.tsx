import { useEffect } from 'react'
import {
	CommandPaletteDescription,
	CommandPaletteLabel,
	CommandPaletteNote,
	CommandPaletteText,
} from 'ui/command-palette'
import { announce } from 'ui/core'
import { Text } from 'ui/text'

/** Props of {@link SearchNote}. */
export type SearchNoteProps = {
	/** What the search has to say. */
	title: string
	/** What the reader can do about it, or what goes on. */
	detail?: string
}

/**
 * A row that tells the state of the search. It is no command, so the highlight
 * skips it, and a live region speaks its text. A title with no detail is muted.
 */
export function SearchNote({ title, detail }: SearchNoteProps) {
	const message = detail ? `${title} ${detail}` : title

	// A note can replace the results, so its first message also needs an announcement.
	useEffect(() => announce(message), [message])

	return (
		// The space above the note is the gap of the panel under the field. A row after it has the same.
		<CommandPaletteNote className="not-last:mb-4">
			<CommandPaletteText>
				<CommandPaletteLabel>
					{detail ? (
						title
					) : (
						<Text as="span" tone="muted">
							{title}
						</Text>
					)}
				</CommandPaletteLabel>

				{detail && <CommandPaletteDescription>{detail}</CommandPaletteDescription>}
			</CommandPaletteText>
		</CommandPaletteNote>
	)
}
