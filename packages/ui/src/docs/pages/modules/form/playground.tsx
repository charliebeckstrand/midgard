import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import type { FormProps } from 'ui/modules/form'
import { Form, FormSubmit } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'

type Invite = { name: string; email: string }

export default function FormPlayground(props: FormProps<Invite>) {
	return (
		<Form
			{...props}
			defaultValues={{ name: '', email: '' }}
			validate={{
				name: (value) => (value.trim() ? undefined : 'Enter a name.'),
				email: (value) => (value.includes('@') ? undefined : 'Enter a valid email address.'),
			}}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Field>
					<Label>Name</Label>
					<Input name="name" placeholder="Wade Cooper" />
					<Message name="name" />
				</Field>
				<Field>
					<Label>Email</Label>
					<Input name="email" type="email" placeholder="wade@example.com" />
					<Message name="email" />
				</Field>
				<FormSubmit>Send invite</FormSubmit>
			</Stack>
		</Form>
	)
}
