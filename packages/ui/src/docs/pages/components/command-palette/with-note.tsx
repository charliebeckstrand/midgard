import { useState } from 'react'
import { Button } from 'ui/button'
import {
	CommandPalette,
	CommandPaletteDescription,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteNote,
	CommandPaletteText,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { foldText } from 'ui/core'
import { useA11yAnnouncements } from 'ui/hooks'
import { profiles } from '../../../data/people.ts'

const SHOWN = 3

function MatchingPeople() {
	const query = foldText(useCommandPaletteDeferredQuery())

	const matches = profiles.filter((person) => foldText(person.name).includes(query))

	const note = matches.length > SHOWN ? `${SHOWN} of ${matches.length} people` : null

	useA11yAnnouncements(note)

	return (
		<>
			{matches.slice(0, SHOWN).map((person) => (
				<CommandPaletteItem key={person.email}>
					<CommandPaletteLabel>{person.name}</CommandPaletteLabel>
				</CommandPaletteItem>
			))}
			{note && (
				<CommandPaletteNote>
					<CommandPaletteText>
						<CommandPaletteDescription>{note}</CommandPaletteDescription>
					</CommandPaletteText>
				</CommandPaletteNote>
			)}
		</>
	)
}

export default function WithNote() {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Button onClick={() => setOpen(true)}>Find a person</Button>
			<CommandPalette
				open={open}
				onOpenChange={setOpen}
				placeholder="Search people"
				triggerShortcut={false}
			>
				<MatchingPeople />
			</CommandPalette>
		</>
	)
}
