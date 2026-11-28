import { Description, Field, Label } from 'ui/fieldset'
import { NumberInput } from 'ui/number-input'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Seats</Label>
			<Description>Your plan sets the number of seats.</Description>
			<NumberInput readOnly defaultValue={5} />
		</Field>
	)
}
