import { DatePicker } from 'ui/date-picker'

export default function ReadOnly() {
	return <DatePicker aria-label="Due date" readOnly defaultValue={new Date(2026, 5, 15)} />
}
