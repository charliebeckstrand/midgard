import { useState } from 'react'
import { Button } from 'ui/button'
import {
	Drawer,
	DrawerBody,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
	DrawerTrigger,
} from 'ui/drawer'
import { Text } from 'ui/text'

export default function Controlled() {
	const [open, setOpen] = useState(false)

	return (
		<>
			<Drawer open={open} onOpenChange={setOpen}>
				<DrawerTrigger>
					<Button variant="outline">Show cart</Button>
				</DrawerTrigger>
				<DrawerPanel>
					<DrawerHeader>
						<DrawerTitle>Cart</DrawerTitle>
					</DrawerHeader>
					<DrawerBody>
						<Text tone="muted">Your cart holds two items. Shipping is free on this order.</Text>
					</DrawerBody>
				</DrawerPanel>
			</Drawer>
			<Text>Value: {open ? 'Open' : 'Closed'}</Text>
		</>
	)
}
