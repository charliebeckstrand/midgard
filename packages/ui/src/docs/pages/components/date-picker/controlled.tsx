import { useState } from 'react'
import { DatePicker } from 'ui/date-picker'
import { Field, Label } from 'ui/fieldset'

export default function Controlled() {
	const [value, setValue] = useState<Date | null>(null)

	return (
		<Field>
			<Label>Due date</Label>
			<DatePicker value={value} onValueChange={setValue} />
		</Field>
	)
}
