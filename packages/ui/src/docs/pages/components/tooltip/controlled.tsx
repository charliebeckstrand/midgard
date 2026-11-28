import { useState } from 'react'
import { Button } from 'ui/button'
import { useHasHover } from 'ui/hooks'
import { Text } from 'ui/text'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'

export default function Controlled() {
	const [open, setOpen] = useState(false)

	// A touch screen gives no hover, so the demo opens on a tap there.
	const trigger = useHasHover() ? 'hover' : 'click'

	return (
		<>
			<Tooltip open={open} onOpenChange={setOpen} trigger={trigger}>
				<TooltipTrigger>
					<Button variant="outline">Archive</Button>
				</TooltipTrigger>
				<TooltipContent>Move the project out of the list.</TooltipContent>
			</Tooltip>
			<Text>Value: {open ? 'Open' : 'Closed'}</Text>
		</>
	)
}
