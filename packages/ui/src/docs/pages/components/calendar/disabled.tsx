import { Calendar } from 'ui/calendar'

export default function Disabled() {
	return <Calendar disabled defaultValue={new Date(2026, 5, 15)} />
}
