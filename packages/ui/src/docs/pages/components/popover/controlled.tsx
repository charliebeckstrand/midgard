import { useState } from 'react'
import { Button } from 'ui/button'
import { Popover, PopoverContent, PopoverTrigger } from 'ui/popover'
import { Text } from 'ui/text'

export default function Controlled() {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Popover open={open} onOpenChange={setOpen}>
				<PopoverTrigger>
					<Button variant="outline">Pickup hours</Button>
				</PopoverTrigger>
				<PopoverContent aria-label="Pickup hours">
					<Text>Monday to Friday, 9:00 AM to 6:00 PM</Text>
				</PopoverContent>
			</Popover>
			<Text>Value: {open ? 'Open' : 'Closed'}</Text>
		</>
	)
}
