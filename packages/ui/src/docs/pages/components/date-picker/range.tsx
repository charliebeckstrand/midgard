import { useState } from 'react'
import { DatePicker } from 'ui/date-picker'
import { Field, Label } from 'ui/fieldset'

export default function Range() {
	const [value, setValue] = useState<[Date, Date] | null>([
		new Date(2026, 11, 28),
		new Date(2027, 0, 3),
	])

	return (
		<Field>
			<Label>Dates</Label>

			<DatePicker range value={value} onValueChange={setValue} />
		</Field>
	)
}
