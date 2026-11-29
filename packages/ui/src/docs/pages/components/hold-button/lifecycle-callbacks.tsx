import { useState } from 'react'
import { HoldButton } from 'ui/hold-button'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'
import { holdEvents } from './hold-events.ts'

export default function LifecycleCallbacks() {
	const [event, setEvent] = useState<keyof typeof holdEvents>()

	return (
		<Stack gap="lg" align="start">
			<HoldButton
				color="amber"
				onHoldStart={() => setEvent('start')}
				onHoldCancel={() => setEvent('cancel')}
				onHoldComplete={() => setEvent('complete')}
			>
				Hold to send
			</HoldButton>
			<Text>Last event: {event ? holdEvents[event] : 'None'}</Text>
		</Stack>
	)
}
