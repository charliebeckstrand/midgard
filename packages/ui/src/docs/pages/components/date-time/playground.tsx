import { DateTime } from 'ui/date-time'

export default function DateTimePlayground() {
	return (
		<DateTime format={{ dateStyle: 'medium', timeStyle: 'short' }} value="2026-10-04T17:00:00Z" />
	)
}
