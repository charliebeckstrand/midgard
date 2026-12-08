import type { CalendarProps } from 'ui/calendar'
import { Calendar } from 'ui/calendar'

export default function CalendarPlayground(props: CalendarProps) {
	return <Calendar defaultValue={new Date(2026, 5, 15)} {...props} />
}
