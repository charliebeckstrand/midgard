import { Button } from 'ui/button'
import type { ChatActivityEvent } from 'ui/modules/chat'
import { ChatActivity } from 'ui/modules/chat'
import { Sheet, SheetBody, SheetHeader, SheetPanel, SheetTitle, SheetTrigger } from 'ui/sheet'

const PHASES = ['Build', 'Test', 'Ship'] as const

const ROUTES = ['north', 'south', 'east', 'west'] as const

/** The steps of a nightly run: a build, a test, and a deploy for each route. */
const events: ChatActivityEvent[] = Array.from({ length: 240 }, (_, index) => {
	const phase = PHASES[Math.floor(index / 80)] ?? 'Ship'

	const route = ROUTES[index % ROUTES.length] ?? 'north'

	const minute = String(index % 60).padStart(2, '0')

	return {
		id: `step-${index}`,
		actor: phase === 'Test' ? 'Tester' : 'Builder',
		text: [
			`${phase === 'Ship' ? 'sent' : 'checked'} the ${route} route `,
			{ kind: 'result', status: index % 17 === 0 ? 'failed' : 'done', label: `step ${index + 1}` },
		],
		timestamp: `${1 + Math.floor(index / 60)}:${minute} AM`,
		status: index % 17 === 0 ? 'failed' : 'done',
		phase,
	}
})

export default function ALongRun() {
	// In the body of a sheet, a log of more than 100 events renders only the
	// rows in view.
	return (
		<Sheet>
			<SheetTrigger>
				<Button variant="outline">Show the nightly run</Button>
			</SheetTrigger>
			<SheetPanel>
				<SheetHeader>
					<SheetTitle>Nightly run</SheetTitle>
				</SheetHeader>
				<SheetBody>
					<ChatActivity title="Ship the nightly build" events={events} />
				</SheetBody>
			</SheetPanel>
		</Sheet>
	)
}
