import { useState } from 'react'
import { Button } from 'ui/button'
import { Field, Label } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, FormSubmit } from 'ui/modules/form'
import {
	Sheet,
	SheetBody,
	SheetClose,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetPanel,
	SheetTitle,
	SheetTrigger,
} from 'ui/sheet'
import { Stack } from 'ui/structure/stack'
import { Textarea } from 'ui/textarea'

export default function WithForm() {
	const [open, setOpen] = useState(false)

	return (
		<Sheet open={open} onOpenChange={setOpen}>
			<SheetTrigger>
				<Button variant="outline">Edit profile</Button>
			</SheetTrigger>
			<SheetPanel>
				<SheetHeader>
					<SheetTitle>Edit profile</SheetTitle>
					<SheetDescription>Other members of your team see these details.</SheetDescription>
				</SheetHeader>
				<Form
					defaultValues={{ name: 'Wade Cooper', email: 'wade@example.com', bio: '' }}
					onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
					onSettled={(outcome) => {
						if (outcome.ok) setOpen(false)
					}}
				>
					<SheetContent>
						<SheetBody>
							<Stack gap="lg">
								<Field autoComplete="name">
									<Label>Full name</Label>
									<Input name="name" />
								</Field>
								<Field autoComplete="email">
									<Label>Email</Label>
									<Input name="email" type="email" />
								</Field>
								<Field>
									<Label>Bio</Label>
									<Textarea name="bio" placeholder="Tell your team about yourself" rows={4} />
								</Field>
							</Stack>
						</SheetBody>
						<SheetFooter>
							<SheetClose>
								<Button type="button" variant="plain">
									Cancel
								</Button>
							</SheetClose>
							<FormSubmit>Save</FormSubmit>
						</SheetFooter>
					</SheetContent>
				</Form>
			</SheetPanel>
		</Sheet>
	)
}
