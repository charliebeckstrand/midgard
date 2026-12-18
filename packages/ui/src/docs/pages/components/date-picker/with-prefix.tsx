import { useId } from 'react'
import { DatePicker } from 'ui/date-picker'
import { Field, Label } from 'ui/fieldset'
import { StatusDot } from 'ui/status'

// An element in the prefix is not part of the name or the description of the
// field. The id of the dot in `aria-describedby` makes a screen reader speak
// "Expired" with the field.
export default function WithPrefix() {
	const statusId = useId()

	return (
		<Field>
			<Label>Expires</Label>
			<DatePicker
				input
				defaultValue={new Date(2026, 5, 15)}
				prefix={<StatusDot id={statusId} status="error" label="Expired" />}
				aria-describedby={statusId}
			/>
		</Field>
	)
}
