import { DateTime } from 'ui/date-time'
import { ChatMessage } from 'ui/modules/chat'
import type { DateText } from 'ui/server'

/**
 * The time of each message, as a server loader writes it with `formatDateText`
 * in the zone of the user: `formatDateText('2026-01-05T17:10:00Z', { hour:
 * 'numeric', minute: 'numeric', timeZone: 'America/Chicago' })`. The first
 * paint shows the time, with no skeleton.
 */
const SENT: DateText = { at: '2026-01-05T17:10:00.000Z', locale: 'en', text: '11:10 AM' }

const REPLIED: DateText = { at: '2026-01-05T17:12:00.000Z', locale: 'en', text: '11:12 AM' }

export default function Timestamped() {
	return (
		<>
			<ChatMessage sender="assistant" timestamp={<DateTime value={SENT} />}>
				Heading out now. ETA 3:00 PM.
			</ChatMessage>
			<ChatMessage sender="user" timestamp={<DateTime value={REPLIED} />}>
				Got it. The door code is 4421.
			</ChatMessage>
		</>
	)
}
