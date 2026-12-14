import { useEffect, useState } from 'react'
import { Button } from 'ui/button'
import type { ChatActivityEvent } from 'ui/modules/chat'
import { ChatActivity } from 'ui/modules/chat'
import { Sheet, SheetBody, SheetHeader, SheetPanel, SheetTitle, SheetTrigger } from 'ui/sheet'

const ROUTES = [
	'north',
	'south',
	'east',
	'west',
	'harbor',
	'airport',
	'depot',
	'market',
	'campus',
	'river',
	'hills',
	'stadium',
] as const

/** Each step of the run: it starts, and a later tick ends it. */
const steps = ROUTES.flatMap((route, index): [ChatActivityEvent, ChatActivityEvent] => {
	const step = {
		id: `check-${route}`,
		actor: 'Tester',
		phase: 'Test',
		timestamp: `9:${String(10 + index * 2).padStart(2, '0')} AM`,
	}

	const failed = route === 'harbor'

	return [
		{ ...step, text: `checks the ${route} route`, status: 'running' },
		{
			...step,
			text: [
				`checked the ${route} route `,
				{
					kind: 'result',
					status: failed ? 'failed' : 'done',
					label: failed ? '2 stops late' : 'on time',
				},
			],
			status: failed ? 'failed' : 'done',
		},
	]
})

/** The log after `tick` ticks: each tick starts a step or ends the step that runs. */
function logAt(tick: number): ChatActivityEvent[] {
	const log = new Map<string, ChatActivityEvent>()

	for (const event of steps.slice(0, tick)) log.set(event.id, event)

	return [...log.values()]
}

/** A run of the agent that comes in while the sheet is open. */
function LiveLog() {
	const [tick, setTick] = useState(1)

	useEffect(() => {
		if (tick >= steps.length) return

		const timer = setTimeout(() => setTick(tick + 1), 900)

		return () => clearTimeout(timer)
	}, [tick])

	return (
		<ChatActivity
			title="Check the delivery routes"
			events={logAt(tick)}
			running={tick < steps.length}
		/>
	)
}

export default function ALiveRun() {
	// The sheet follows the newest step while the reader is at its end, and a
	// screen reader hears each step that ends.
	return (
		<Sheet>
			<SheetTrigger>
				<Button variant="outline">Watch the run</Button>
			</SheetTrigger>
			<SheetPanel>
				<SheetHeader>
					<SheetTitle>Route check</SheetTitle>
				</SheetHeader>
				<SheetBody>
					<LiveLog />
				</SheetBody>
			</SheetPanel>
		</Sheet>
	)
}
