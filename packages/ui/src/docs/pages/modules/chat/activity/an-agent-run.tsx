import { useState } from 'react'
import type { ChatAgUiActivityOptions, ChatAgUiEvent } from 'ui/modules/chat'
import {
	AG_UI_ACTIVITY_START,
	ChatActivity,
	decideAgUiActivity,
	readAgUiActivity,
} from 'ui/modules/chat'

const MINUTE = 60_000

// The question of the agent before the deploy.
const PROMPT = { text: 'Deploy to the north routes now?' }

// The events of one AG-UI run, as an agent streams them. The time of each is
// in milliseconds.
const run: ChatAgUiEvent[] = [
	{ type: 'STEP_STARTED', stepName: 'Check', timestamp: 0 },
	{ type: 'SUBAGENT_STARTED', subagentRunId: 'tests', name: 'Tester', timestamp: 0 },
	{
		type: 'TOOL_CALL_START',
		toolCallId: 'routes',
		toolCallName: 'run_tests',
		subagentRunId: 'tests',
		timestamp: 0,
	},
	{ type: 'TOOL_CALL_START', toolCallId: 'lint', toolCallName: 'lint', timestamp: 2_000 },
	{
		type: 'TOOL_CALL_RESULT',
		messageId: 'm1',
		toolCallId: 'lint',
		content: 'No problems.',
		timestamp: 9_000,
	},
	{
		type: 'TOOL_CALL_RESULT',
		messageId: 'm2',
		toolCallId: 'routes',
		content: '112 of 112 passed.',
		timestamp: 2 * MINUTE,
	},
	{ type: 'SUBAGENT_FINISHED', subagentRunId: 'tests', timestamp: 2 * MINUTE },
	{ type: 'STEP_FINISHED', stepName: 'Check', timestamp: 2 * MINUTE },
	{ type: 'STEP_STARTED', stepName: 'Ship', timestamp: 2 * MINUTE },
	{ type: 'TOOL_CALL_START', toolCallId: 'deploy', toolCallName: 'deploy', timestamp: 2 * MINUTE },
	{
		type: 'RUN_FINISHED',
		outcome: {
			type: 'interrupt',
			interrupts: [
				{
					id: 'ok-deploy',
					reason: 'tool_approval',
					message: PROMPT.text,
					toolCallId: 'deploy',
				},
			],
		},
	},
]

// The app gives each tool a line in its own words, and the time of day.
const LINES: Record<string, { text: string }> = {
	run_tests: { text: 'ran the route tests' },
	lint: { text: 'checked the imports' },
	deploy: { text: 'asks to deploy the build' },
}

const options: ChatAgUiActivityOptions = {
	actor: 'Builder',
	describe: (subject) =>
		subject.kind === 'call' ? (LINES[subject.name]?.text ?? subject.name) : subject.reason,
	formatTime: (time) => `9:${String(12 + Math.floor(time / MINUTE)).padStart(2, '0')} AM`,
}

const folded = run.reduce(
	(log, event) => readAgUiActivity(log, event, options),
	AG_UI_ACTIVITY_START,
)

export default function AnAgentRun() {
	const [log, setLog] = useState(folded)

	// The answer goes back to the agent in the resume of the next run
	// (`toAgUiResume`).
	return (
		<ChatActivity
			title="Deploy the alert fix"
			events={log.events}
			running={log.running}
			onDecide={(id, decision) => setLog(decideAgUiActivity(log, id, decision))}
		/>
	)
}
