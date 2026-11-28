import { Button } from 'ui/button'
import { useHasHover } from 'ui/hooks'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'

export default function Disabled() {
	// A touch screen gives no hover, so the demo opens on a tap there.
	const trigger = useHasHover() ? 'hover' : 'click'

	return (
		<Tooltip disabled trigger={trigger}>
			<TooltipTrigger>
				<Button variant="outline">Publish</Button>
			</TooltipTrigger>
			<TooltipContent>Make the page visible to everyone with the link.</TooltipContent>
		</Tooltip>
	)
}
