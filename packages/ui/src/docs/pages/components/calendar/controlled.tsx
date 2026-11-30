import { useState } from 'react'
import { Calendar } from 'ui/calendar'

export default function Controlled() {
	const [value, setValue] = useState<Date | null>(new Date(2026, 5, 15))

	return <Calendar value={value} onValueChange={setValue} />
}
