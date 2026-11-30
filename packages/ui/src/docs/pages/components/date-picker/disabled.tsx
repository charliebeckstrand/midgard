import { DatePicker } from 'ui/date-picker'

export default function Disabled() {
	return <DatePicker aria-label="Due date" disabled defaultValue={new Date(2026, 5, 15)} />
}
