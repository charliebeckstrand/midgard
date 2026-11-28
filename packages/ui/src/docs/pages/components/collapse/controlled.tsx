import { useState } from 'react'
import { Button } from 'ui/button'
import { Collapse, CollapsePanel } from 'ui/collapse'
import { Text } from 'ui/text'

// The button is in the collapse, so a closed collapse is not an empty box below
// the button. The padding of the panel body spaces the text from the button. It
// is in the height that animates, so the panel closes to zero.
export default function Controlled() {
	const [open, setOpen] = useState(false)

	return (
		<Collapse open={open} onOpenChange={setOpen}>
			<Button aria-expanded={open} onClick={() => setOpen(!open)}>
				{open ? 'Hide details' : 'Show details'}
			</Button>
			<CollapsePanel className="pt-4">
				<Text tone="muted">
					Express shipping arrives in one business day. Order before 2:00 PM to ship the same day.
				</Text>
			</CollapsePanel>
		</Collapse>
	)
}
