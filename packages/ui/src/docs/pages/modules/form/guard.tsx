import { useState } from 'react'
import { Button } from 'ui/button'
import {
	Drawer,
	DrawerBody,
	DrawerClose,
	DrawerFooter,
	DrawerHeader,
	DrawerPanel,
	DrawerTitle,
	DrawerTrigger,
} from 'ui/drawer'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, FormGuard, FormSubmit } from 'ui/modules/form'

export default function Guard() {
	const [open, setOpen] = useState(false)

	return (
		<Drawer open={open} onOpenChange={setOpen}>
			<DrawerTrigger>
				<Button>Edit profile</Button>
			</DrawerTrigger>
			<DrawerPanel>
				<DrawerHeader closable>
					<DrawerTitle>Edit profile</DrawerTitle>
				</DrawerHeader>
				<Form defaultValues={{ username: 'wade' }} onSettled={() => setOpen(false)}>
					<FormGuard />
					<DrawerBody>
						<Field autoComplete="username">
							<Label>Username</Label>
							<Input name="username" />
						</Field>
					</DrawerBody>
					<DrawerFooter>
						<DrawerClose>
							<Button type="button" variant="plain">
								Cancel
							</Button>
						</DrawerClose>
						<FormSubmit>Save</FormSubmit>
					</DrawerFooter>
				</Form>
			</DrawerPanel>
		</Drawer>
	)
}
