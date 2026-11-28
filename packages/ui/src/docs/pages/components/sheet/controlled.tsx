import { useState } from 'react'
import { Button } from 'ui/button'
import { Sheet, SheetBody, SheetHeader, SheetPanel, SheetTitle, SheetTrigger } from 'ui/sheet'
import { Text } from 'ui/text'

export default function Controlled() {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Sheet open={open} onOpenChange={setOpen}>
				<SheetTrigger>
					<Button variant="outline">Show notifications</Button>
				</SheetTrigger>
				<SheetPanel>
					<SheetHeader>
						<SheetTitle>Notifications</SheetTitle>
					</SheetHeader>
					<SheetBody>
						<Text tone="muted">You have no new notifications.</Text>
					</SheetBody>
				</SheetPanel>
			</Sheet>
			<Text>Value: {open ? 'Open' : 'Closed'}</Text>
		</>
	)
}
