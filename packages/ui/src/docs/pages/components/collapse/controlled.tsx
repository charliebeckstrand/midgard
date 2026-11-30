import { useState } from 'react'
import { Collapse, CollapsePanel, CollapseTrigger } from 'ui/collapse'
import { Text } from 'ui/text'

export default function Controlled() {
	const [open, setOpen] = useState(false)

	return (
		<Collapse open={open} onOpenChange={setOpen}>
			<CollapseTrigger>Show details</CollapseTrigger>
			<CollapsePanel>
				<Text tone="muted">
					Your order ships in one business day. You get a tracking link by email.
				</Text>
			</CollapsePanel>
		</Collapse>
	)
}
