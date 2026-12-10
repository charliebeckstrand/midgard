import { useState } from 'react'
import { Button } from 'ui/button'
import {
	CommandPalette,
	CommandPaletteItem,
	CommandPaletteItems,
	CommandPaletteLabel,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { foldText } from 'ui/core'

const commands = Array.from({ length: 5000 }, (_, index) => {
	const id = index + 1

	return { id, label: `Command ${id}` }
})

function MatchingCommands() {
	const query = foldText(useCommandPaletteDeferredQuery())

	const matches = commands.filter((command) => foldText(command.label).includes(query))

	return (
		// The dialog body is the scroller. It grows with the rows up to the cap of the panel.
		<CommandPaletteItems items={matches} getKey={(command) => String(command.id)}>
			{(command) => (
				<CommandPaletteItem>
					<CommandPaletteLabel>{command.label}</CommandPaletteLabel>
				</CommandPaletteItem>
			)}
		</CommandPaletteItems>
	)
}

export default function Virtualized() {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Button onClick={() => setOpen(true)}>Search 5,000 commands</Button>
			<CommandPalette open={open} onOpenChange={setOpen} triggerShortcut={false}>
				<MatchingCommands />
			</CommandPalette>
		</>
	)
}
