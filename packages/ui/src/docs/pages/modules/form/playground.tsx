import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, FormSubmit } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'

export default function FormPlayground() {
	return (
		<Form
			defaultValues={{ name: '', email: '' }}
			validate={{
				email: (value) => (value.includes('@') ? undefined : 'Enter a valid email address.'),
			}}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Field>
					<Label>Name</Label>
					<Input name="name" required placeholder="Wade Cooper" />
					<Message name="name" />
				</Field>
				<Field>
					<Label>Email</Label>
					<Input name="email" required type="email" placeholder="wade@example.com" />
					<Message name="email" />
				</Field>
				<FormSubmit>Send invite</FormSubmit>
			</Stack>
		</Form>
	)
}
