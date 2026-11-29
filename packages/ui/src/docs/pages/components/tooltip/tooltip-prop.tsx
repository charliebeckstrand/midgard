import { Save, Trash } from 'lucide-react'
import { Badge } from 'ui/badge'
import { Button } from 'ui/button'
import { useHasHover } from 'ui/hooks'
import { IconButton } from 'ui/icon-button'

export default function TooltipProp() {
	// A touch screen gives no hover, so the demo opens on a tap there.
	const trigger = useHasHover() ? 'hover' : 'click'

	return (
		<>
			<Button variant="outline" tooltip={{ content: 'Saves a draft of the order', trigger }}>
				Save
			</Button>
			<IconButton
				icon={<Trash />}
				aria-label="Delete"
				tooltip={{ content: true, placement: 'bottom', trigger }}
			/>
			<IconButton icon={<Save />} aria-label="Save" tooltip={{ content: true, trigger }} />
			<Badge color="green" tooltip={{ content: 'Shipped on Tuesday', trigger }}>
				On time
			</Badge>
		</>
	)
}
