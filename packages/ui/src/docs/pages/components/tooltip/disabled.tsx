import { Button } from 'ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'

export default function Disabled() {
	return (
		<Tooltip disabled>
			<TooltipTrigger>
				<Button variant="outline">Publish</Button>
			</TooltipTrigger>
			<TooltipContent>Make the page visible to everyone with the link.</TooltipContent>
		</Tooltip>
	)
}
