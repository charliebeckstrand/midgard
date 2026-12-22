import { useState } from 'react'
import { HoldButton } from 'ui/hold-button'
import { Stack } from 'ui/structure/stack'
import { Text } from 'ui/text'

export default function LifecycleCallbacks() {
	const [event, setEvent] = useState('None')

	return (
		<Stack gap="lg" align="start">
			<HoldButton
				color="amber"
				onHoldStart={() => setEvent('Hold start')}
				onHoldCancel={() => setEvent('Hold cancel')}
				onHoldComplete={() => setEvent('Hold complete')}
			>
				Hold to send
			</HoldButton>
			<Text>Last event: {event}</Text>
		</Stack>
	)
}
