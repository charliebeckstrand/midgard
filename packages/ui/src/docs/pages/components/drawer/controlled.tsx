import { useState } from 'react'
import { Button } from 'ui/button'
import {
	Drawer,
	DrawerBody,
	DrawerDescription,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
	DrawerTrigger,
} from 'ui/drawer'
import { Text } from 'ui/text'

export default function Controlled() {
	const [open, setOpen] = useState(false)

	return (
		<Drawer open={open} onOpenChange={setOpen}>
			<DrawerTrigger>
				<Button variant="outline">Track order</Button>
			</DrawerTrigger>
			<DrawerPanel>
				<DrawerHeader>
					<DrawerTitle>Order #1042</DrawerTitle>
					<DrawerDescription>Arrives Thursday, June 18</DrawerDescription>
				</DrawerHeader>
				<DrawerBody>
					<Text tone="muted">
						Your order left the warehouse on Monday. The carrier scans it at each stop, and this
						page shows each new scan.
					</Text>
				</DrawerBody>
				{/* With no footer of its own, the drawer shows the standard Close button. */}
			</DrawerPanel>
		</Drawer>
	)
}
