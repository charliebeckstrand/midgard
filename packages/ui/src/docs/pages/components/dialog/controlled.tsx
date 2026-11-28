import { useState } from 'react'
import { Button } from 'ui/button'
import {
	Dialog,
	DialogBody,
	DialogHeader,
	DialogPanel,
	DialogTitle,
	DialogTrigger,
} from 'ui/dialog'
import { Text } from 'ui/text'

export default function Controlled() {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Dialog open={open} onOpenChange={setOpen}>
				<DialogTrigger>
					<Button variant="outline">Show shortcuts</Button>
				</DialogTrigger>
				<DialogPanel>
					<DialogHeader>
						<DialogTitle>Keyboard shortcuts</DialogTitle>
					</DialogHeader>
					<DialogBody>
						<Text tone="muted">Press the question mark key on any page to open this list.</Text>
					</DialogBody>
				</DialogPanel>
			</Dialog>
			<Text>Value: {open ? 'Open' : 'Closed'}</Text>
		</>
	)
}
