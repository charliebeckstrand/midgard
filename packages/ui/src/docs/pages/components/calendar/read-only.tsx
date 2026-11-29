import { Calendar } from 'ui/calendar'

export default function ReadOnly() {
	return <Calendar readOnly defaultValue={new Date(2026, 5, 15)} />
}
