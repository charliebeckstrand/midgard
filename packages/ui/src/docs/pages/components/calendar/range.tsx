import { useState } from 'react'
import { CalendarRange } from 'ui/calendar'
import { DateTime } from 'ui/date-time'
import { Text } from 'ui/text'

export default function Range() {
	const [value, setValue] = useState<[Date, Date] | null>([
		new Date(2026, 5, 8),
		new Date(2026, 5, 12),
	])

	return (
		<>
			<CalendarRange value={value} onValueChange={setValue} />
			<Text>
				Value:{' '}
				{value ? (
					<>
						<DateTime value={value[0]} format={{ dateStyle: 'long' }} /> to{' '}
						<DateTime value={value[1]} format={{ dateStyle: 'long' }} />
					</>
				) : (
					'Empty'
				)}
			</Text>
		</>
	)
}
