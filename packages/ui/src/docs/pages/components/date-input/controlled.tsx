import { useState } from 'react'
import { DateInput } from 'ui/date-input'

export default function Controlled() {
	const [value, setValue] = useState<Date | null>(new Date(2026, 5, 15))

	return (
		<DateInput aria-label="Ship date" format="MM/DD/YYYY" value={value} onValueChange={setValue} />
	)
}
