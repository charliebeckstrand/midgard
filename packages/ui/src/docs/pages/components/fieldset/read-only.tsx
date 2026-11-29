import { Field, Fieldset, Label, Legend } from 'ui/fieldset'
import { Input } from 'ui/input'
import { Stack } from 'ui/structure/stack'

export default function ReadOnly() {
	return (
		<Fieldset readOnly>
			<Legend>Billing address</Legend>
			<Stack gap="lg">
				<Field>
					<Label>Street</Label>
					<Input defaultValue="123 Main St" />
				</Field>
				<Field>
					<Label>City</Label>
					<Input defaultValue="Springfield" />
				</Field>
			</Stack>
		</Fieldset>
	)
}
