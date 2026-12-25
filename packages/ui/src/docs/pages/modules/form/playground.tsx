import { Field, Label } from 'ui/fieldset'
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
				<Field name="name" required>
					<Label>Name</Label>
					<Input placeholder="Wade Cooper" />
				</Field>
				<Field name="email" required>
					<Label>Email</Label>
					<Input type="email" placeholder="wade@example.com" />
				</Field>
				<FormSubmit>Send invite</FormSubmit>
			</Stack>
		</Form>
	)
}
