import { useState } from 'react'
import type { ChatActivityEvent } from 'ui/modules/chat'
import { ChatActivity } from 'ui/modules/chat'

const initial: ChatActivityEvent[] = [
	{
		id: 'tests',
		actor: 'Builder',
		text: ['ran the tests ', { kind: 'result', status: 'done', label: '40 of 40 passed' }],
		timestamp: '9:12 AM',
		status: 'done',
	},
	{
		id: 'merge',
		actor: 'Builder',
		text: ['asks to merge ', { kind: 'ref', icon: 'pull-request', label: 'PR 218' }],
		timestamp: '9:13 AM',
		quote: { text: 'Every test passes. Merge into **main** now?', decision: 'pending' },
	},
]

export default function ARequest() {
	const [events, setEvents] = useState(initial)

	// The log gives the answer to the owner, and the owner writes it on the
	// event. The agent then reads it from the store.
	return (
		<ChatActivity
			title="Merge the alert fix"
			events={events}
			onDecide={(id, decision) =>
				setEvents((prev) =>
					prev.map((event) =>
						event.id === id && event.quote
							? { ...event, quote: { ...event.quote, decision } }
							: event,
					),
				)
			}
		/>
	)
}
