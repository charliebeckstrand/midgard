import { DatePicker } from 'ui/date-picker'
import { Field, Label } from 'ui/fieldset'
import { StatusDot } from 'ui/status'

export default function WithPrefix() {
	return (
		<Field>
			<Label>Expires</Label>
			<DatePicker
				input
				defaultValue={new Date(2026, 5, 15)}
				prefix={<StatusDot status="error" label="Expired" />}
			/>
		</Field>
	)
}
