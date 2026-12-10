import { DatePicker } from 'ui/date-picker'
import type { DateText } from 'ui/server'

/**
 * The text of the day, as a server loader writes it with `formatDateText`:
 * `formatDateText('2026-06-15', { timeZone: 'UTC' })`.
 */
const DUE_TEXT: DateText = { at: '2026-06-15T00:00:00.000Z', locale: 'en', text: '6/15/2026' }

/**
 * The trigger shows the text of the server from the first paint, with no
 * skeleton. A new date gets its text in the browser.
 */
export default function ServerText() {
	return (
		<DatePicker aria-label="Due date" defaultValue={new Date(2026, 5, 15)} dateText={DUE_TEXT} />
	)
}
