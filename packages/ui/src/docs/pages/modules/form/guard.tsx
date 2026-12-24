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
import { Flex } from 'ui/structure/flex'

export default function Guard() {
	return (
		<Drawer>
			<DrawerTrigger>
				<Button>Edit profile</Button>
			</DrawerTrigger>
			<DrawerPanel>
				<DrawerHeader closable>
					<DrawerTitle>Edit profile</DrawerTitle>
				</DrawerHeader>
				<Form defaultValues={{ username: 'wade' }}>
					<FormGuard />
					<DrawerBody>
						<Field autoComplete="username">
							<Label>Username</Label>
							<Input name="username" />
						</Field>
					</DrawerBody>
					<DrawerFooter>
						<Flex gap="sm" justify="end" full>
							<DrawerClose>
								<Button type="button" variant="plain">
									Cancel
								</Button>
							</DrawerClose>
							<FormSubmit>Save</FormSubmit>
						</Flex>
					</DrawerFooter>
				</Form>
			</DrawerPanel>
		</Drawer>
	)
}
