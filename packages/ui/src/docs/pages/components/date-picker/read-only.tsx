import { DatePicker } from 'ui/date-picker'
import { Field, Label } from 'ui/fieldset'

export default function ReadOnly() {
	return (
		<Field>
			<Label>Due date</Label>
			<DatePicker readOnly defaultValue={new Date(2026, 5, 15)} />
		</Field>
	)
}
