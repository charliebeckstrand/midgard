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
import { groups } from './commands.tsx'

const commands = groups.flatMap((group) => group.commands)

const unavailable = new Set(['openFile'])

function MatchingCommands() {
	const query = foldText(useCommandPaletteDeferredQuery())

	return commands
		.filter((command) => foldText(command.label).includes(query))
		.map((command) => (
			<CommandPaletteItem key={command.id} disabled={unavailable.has(command.id)}>
				<Icon icon={command.icon} />
				<CommandPaletteLabel>{command.label}</CommandPaletteLabel>
			</CommandPaletteItem>
		))
}

export default function DisabledItem() {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Button onClick={() => setOpen(true)}>Open command palette</Button>
			<CommandPalette open={open} onOpenChange={setOpen} triggerShortcut={false}>
				<MatchingCommands />
			</CommandPalette>
		</>
	)
}
