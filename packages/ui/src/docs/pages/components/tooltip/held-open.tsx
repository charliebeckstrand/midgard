import { Info } from 'lucide-react'
import { useState } from 'react'
import { Field, Label } from 'ui/fieldset'
import { useHasHover } from 'ui/hooks'
import { IconButton } from 'ui/icon-button'
import { Input } from 'ui/input'
import { Flex } from 'ui/structure/flex'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'

export default function HeldOpen() {
	const [editing, setEditing] = useState(false)

	// A touch screen gives no hover, so the tooltip opens on a tap there.
	const trigger = useHasHover() ? 'hover' : 'click'

	// The focus of the input holds the tooltip of the button open. After that,
	// the button controls it again.
	return (
		<Field>
			<Label>Workspace name</Label>
			<Flex gap="sm" align="center">
				<Input
					name="workspace"
					autoComplete="off"
					onFocus={() => setEditing(true)}
					onBlur={() => setEditing(false)}
				/>
				<Tooltip open={editing} trigger={trigger}>
					<TooltipTrigger>
						<IconButton icon={<Info />} aria-label="Name rules" variant="plain" />
					</TooltipTrigger>
					<TooltipContent>Use 3 to 20 letters.</TooltipContent>
				</Tooltip>
			</Flex>
		</Field>
	)
}
