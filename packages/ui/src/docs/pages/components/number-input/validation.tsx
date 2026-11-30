import { Field, Label, Message } from 'ui/fieldset'
import { NumberInput } from 'ui/number-input'

export default function Validation() {
	return (
		<Field severity="error">
			<Label>Quantity</Label>
			<NumberInput min={0} defaultValue={0} />
			<Message>Enter a quantity of 1 or more.</Message>
		</Field>
	)
}
