import { DateInput } from 'ui/date-input'
import { Field, Label } from 'ui/fieldset'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Order date</Label>
			<DateInput format="MM/DD/YYYY" readOnly defaultValue={new Date(2026, 5, 15)} />
		</Field>
	)
}
