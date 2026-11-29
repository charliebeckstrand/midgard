import { Control } from 'ui/control'
import { Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, FormSubmit } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'

export default function Required() {
	return (
		<Form
			defaultValues={{ name: '' }}
			validate={{ name: (value) => (value.trim() ? undefined : 'Enter your full name.') }}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Control required>
					<Label>Full name</Label>
					<Input name="name" placeholder="Wade Cooper" />
					<Message name="name" />
				</Control>
				<FormSubmit>Submit</FormSubmit>
			</Stack>
		</Form>
	)
}
