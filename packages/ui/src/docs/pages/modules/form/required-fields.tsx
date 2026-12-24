import { Field, Label, Message } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Form, FormSubmit, useFormField } from 'ui/modules/form'
import { Stack } from 'ui/structure/stack'
import { SwitchChoice } from 'ui/switch'

/** The address is required only for a delivery. */
function AddressField() {
	const method = useFormField('method')

	return (
		<Field>
			<Label>Address</Label>
			<Input name="address" required={method?.value === 'delivery'} />
			<Message name="address" />
		</Field>
	)
}

export default function RequiredFields() {
	return (
		<Form
			defaultValues={{ name: '', method: 'delivery', address: '' }}
			onSubmit={() => new Promise((resolve) => setTimeout(resolve, 1000))}
		>
			<Stack gap="lg">
				<Field>
					<Label>Name</Label>
					<Input name="name" required />
					<Message name="name" />
				</Field>
				<SwitchChoice
					name="method"
					aria-label="Method"
					options={[
						{ value: 'delivery', label: 'Delivery' },
						{ value: 'pickup', label: 'Pickup' },
					]}
				/>
				<AddressField />
				<FormSubmit>Place order</FormSubmit>
			</Stack>
		</Form>
	)
}
