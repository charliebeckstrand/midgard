import { useState } from 'react'
import { DatePicker } from 'ui/date-picker'

export default function Controlled() {
	const [value, setValue] = useState<Date | null>(null)

	return <DatePicker aria-label="Due date" value={value} onValueChange={setValue} />
}
