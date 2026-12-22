import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'

export default function HeldOpen() {
	const [editing, setEditing] = useState(false)

	// The focus of the input holds the tooltip open, so it stays while the
	// pointer leaves and the reader types.
	return (
		<Field>
			<Label>Workspace name</Label>
			<Tooltip open={editing} placement="bottom-start">
				<TooltipTrigger>
					<Input
						name="workspace"
						autoComplete="off"
						onFocus={() => setEditing(true)}
						onBlur={() => setEditing(false)}
					/>
				</TooltipTrigger>
				<TooltipContent>Use 3 to 20 letters.</TooltipContent>
			</Tooltip>
		</Field>
	)
}
