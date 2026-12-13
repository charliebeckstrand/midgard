import type { ChatActivityEvent } from 'ui/modules/chat'
import { ChatActivity } from 'ui/modules/chat'

const events: ChatActivityEvent[] = [
	{
		id: 'e1',
		actor: 'Planner',
		text: ['opened ', { kind: 'ref', icon: 'branch', label: 'late-stop-alerts' }],
		timestamp: '9:02 AM',
		phase: 'Build',
	},
	{
		id: 'e2',
		actor: 'Builder',
		text: [
			'moved the alert rule into ',
			{ kind: 'ref', icon: 'file', label: 'alerts.ts' },
			' ',
			{ kind: 'diff', added: 48, removed: 12 },
		],
		timestamp: '9:06 AM',
		phase: 'Build',
		quote: { text: 'A stop is late when its window closes before the truck reaches it.' },
	},
	{
		id: 'e3',
		actor: 'Builder',
		text: ['ran the tests ', { kind: 'result', status: 'failed', label: '3 of 40 failed' }],
		timestamp: '9:08 AM',
		status: 'failed',
		duration: 74_000,
		detail:
			'- `window.test.ts`: a stop at 11 PM closes on the next day\n- `alerts.test.ts`: a late stop in Denver is on time\n- `alerts.test.ts`: a stop with no window is late',
		phase: 'Test',
	},
	{
		id: 'e4',
		actor: 'Builder',
		text: [
			'fixed the time zone of the window in ',
			{ kind: 'ref', icon: 'file', label: 'window.ts' },
			' ',
			{ kind: 'diff', added: 5, removed: 3 },
		],
		timestamp: '9:11 AM',
		phase: 'Test',
	},
	{
		id: 'e5',
		actor: 'Builder',
		text: ['ran the tests again ', { kind: 'result', status: 'done', label: '40 of 40 passed' }],
		timestamp: '9:12 AM',
		status: 'done',
		duration: 71_000,
		phase: 'Test',
	},
	{
		id: 'e6',
		actor: 'Builder',
		text: ['asks to merge ', { kind: 'ref', icon: 'pull-request', label: 'PR 218' }],
		timestamp: '9:13 AM',
		phase: 'Ship',
		quote: {
			text: 'Every test passes. Merge into **main** now?',
			decision: 'approved',
		},
	},
	{ id: 'e7', text: 'Deployed to the north routes', timestamp: '9:15 AM', phase: 'Ship' },
]

export default function ARunOfWork() {
	return <ChatActivity title="Fix the late-stop alerts" events={events} />
}
