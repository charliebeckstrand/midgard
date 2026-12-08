import { useState } from 'react'
import { Button } from 'ui/button'
import type { CommandPaletteProps } from 'ui/command-palette'
import {
	CommandPalette,
	CommandPaletteGroup,
	CommandPaletteHeading,
	CommandPaletteItem,
	CommandPaletteLabel,
	CommandPaletteShortcut,
	useCommandPaletteDeferredQuery,
} from 'ui/command-palette'
import { foldText } from 'ui/core'
import { Icon } from 'ui/icon'
import { groups } from './commands.tsx'

function MatchingCommands() {
	const query = foldText(useCommandPaletteDeferredQuery())

	return groups.map(({ title, commands }) => {
		const matches = commands.filter((command) => foldText(command.label).includes(query))

		if (matches.length === 0) return null

		return (
			<CommandPaletteGroup key={title}>
				<CommandPaletteHeading>{title}</CommandPaletteHeading>
				{matches.map((command) => (
					<CommandPaletteItem key={command.id}>
						<Icon icon={command.icon} />
						<CommandPaletteLabel>{command.label}</CommandPaletteLabel>
						{command.shortcut && (
							<CommandPaletteShortcut>{command.shortcut}</CommandPaletteShortcut>
						)}
					</CommandPaletteItem>
				))}
			</CommandPaletteGroup>
		)
	})
}

export default function CommandPalettePlayground(props: CommandPaletteProps) {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Button onClick={() => setOpen(true)}>Open command palette</Button>
			<CommandPalette {...props} open={open} onOpenChange={setOpen} triggerShortcut={false}>
				<MatchingCommands />
			</CommandPalette>
		</>
	)
}
