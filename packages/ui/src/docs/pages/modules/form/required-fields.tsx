import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, FormSubmit, useFormField } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'
import { Switch, SwitchField } from 'ui/switch'

/** The address is required only for a delivery. */
function AddressField() {
	const delivery = useFormField('delivery')

	return (
		<Field>
			<Label>Address</Label>
			<Input name="address" required={delivery?.value === true} />
			<Message name="address" />
		</Field>
	)
}

export default function RequiredFields() {
	return (
		<Form
			defaultValues={{ name: '', delivery: true, address: '' }}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Field>
					<Label>Name</Label>
					<Input name="name" required />
					<Message name="name" />
				</Field>
				<SwitchField>
					<Switch name="delivery" />
					<Label>Deliver my order</Label>
				</SwitchField>
				<AddressField />
				<FormSubmit>Place order</FormSubmit>
			</Stack>
		</Form>
	)
}
