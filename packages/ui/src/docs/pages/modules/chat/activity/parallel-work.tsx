import type { ChatActivityEvent } from 'ui/modules/chat'
import { ChatActivity } from 'ui/modules/chat'

const events: ChatActivityEvent[] = [
	{
		id: 'e1',
		actor: 'Builder',
		text: ['opened ', { kind: 'ref', icon: 'pull-request', label: 'PR 218' }],
		timestamp: '9:13 AM',
		phase: 'Check',
	},
	{
		id: 'e2',
		actor: 'Tester',
		text: 'ran the alert tests',
		timestamp: '9:13 AM',
		status: 'done',
		phase: 'Check',
		lane: 1,
	},
	{
		id: 'e3',
		actor: 'Linter',
		text: [
			'checked ',
			{ kind: 'ref', icon: 'file', label: 'alerts.ts' },
			' ',
			{ kind: 'result', status: 'failed', label: '2 problems' },
		],
		timestamp: '9:13 AM',
		status: 'failed',
		phase: 'Check',
		lane: 2,
	},
	{
		id: 'e4',
		actor: 'Tester',
		text: ['ran the route tests ', { kind: 'result', status: 'done', label: '112 of 112 passed' }],
		timestamp: '9:14 AM',
		status: 'done',
		phase: 'Check',
		lane: 1,
	},
	{
		id: 'e5',
		actor: 'Linter',
		text: ['sorted the imports of ', { kind: 'ref', icon: 'file', label: 'alerts.ts' }],
		timestamp: '9:14 AM',
		status: 'done',
		phase: 'Check',
		lane: 2,
	},
	{
		id: 'e6',
		actor: 'Builder',
		text: ['merged both checks into ', { kind: 'ref', icon: 'pull-request', label: 'PR 218' }],
		timestamp: '9:15 AM',
		phase: 'Ship',
	},
	{
		id: 'e7',
		actor: 'Deployer',
		text: 'is sending the build to the north routes',
		timestamp: '9:16 AM',
		status: 'running',
		phase: 'Ship',
	},
]

export default function ParallelWork() {
	return <ChatActivity title="Check PR 218" events={events} />
}
