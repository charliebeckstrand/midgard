import { Button } from 'ui/button'
import { useHasHover } from 'ui/hooks'
import type { TooltipProps } from 'ui/tooltip'
import { Tooltip, TooltipContent, TooltipTrigger } from 'ui/tooltip'

export default function TooltipPlayground({ trigger }: Pick<TooltipProps, 'trigger'>) {
	// A touch screen gives no hover, so the demo opens on a tap there.
	const hasHover = useHasHover()

	return (
		<Tooltip trigger={hasHover ? trigger : 'click'}>
			<TooltipTrigger>
				<Button variant="outline">Publish</Button>
			</TooltipTrigger>
			<TooltipContent>Make the page visible to everyone with the link.</TooltipContent>
		</Tooltip>
	)
}
