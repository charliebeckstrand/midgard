import { useState } from 'react'
import { Button } from 'ui/button'
import {
	CommandPalette,
	CommandPaletteItem,
	CommandPaletteLabel,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { foldText } from 'ui/core'
import { Icon } from 'ui/icon'
import { Text } from 'ui/text'
import { groups } from './commands.tsx'

const commands = groups.flatMap((group) => group.commands)

function MatchingCommands() {
	const query = foldText(useCommandPaletteDeferredQuery())

	return commands
		.filter((command) => foldText(command.label).includes(query))
		.map((command) => (
			<CommandPaletteItem key={command.id}>
				<Icon icon={command.icon} />
				<CommandPaletteLabel>{command.label}</CommandPaletteLabel>
			</CommandPaletteItem>
		))
}

export default function Controlled() {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Button onClick={() => setOpen(true)}>Open command palette</Button>
			<CommandPalette open={open} onOpenChange={setOpen} triggerShortcut={false}>
				<MatchingCommands />
			</CommandPalette>
			<Text>Value: {open ? 'Open' : 'Closed'}</Text>
		</>
	)
}
