import { DatePicker } from 'ui/date-picker'

function isWeekend(date: Date) {
	return date.getDay() === 0 || date.getDay() === 6
}

export default function DisabledDays() {
	return <DatePicker aria-label="Delivery date" isDayDisabled={isWeekend} />
}
