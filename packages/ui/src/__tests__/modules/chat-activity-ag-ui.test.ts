// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type {
	ChatAgUiActivity,
	ChatAgUiActivityOptions,
} from '../../modules/chat/engine/chat-activity-ag-ui'
import {
	AG_UI_ACTIVITY_START,
	decideAgUiActivity,
	readAgUiActivity,
} from '../../modules/chat/engine/chat-activity-ag-ui'
import type { ChatAgUiEvent } from '../../modules/chat/engine/chat-ag-ui'

/** The log after each event, from the start. */
function fold(events: ChatAgUiEvent[], options?: ChatAgUiActivityOptions): ChatAgUiActivity {
	return events.reduce((log, event) => readAgUiActivity(log, event, options), AG_UI_ACTIVITY_START)
}

const start = (id: string, name: string, more: Record<string, unknown> = {}): ChatAgUiEvent => ({
	type: 'TOOL_CALL_START',
	toolCallId: id,
	toolCallName: name,
	...more,
})

const result = (
	id: string,
	content: string,
	more: Record<string, unknown> = {},
): ChatAgUiEvent => ({
	type: 'TOOL_CALL_RESULT',
	messageId: `m-${id}`,
	toolCallId: id,
	content,
	...more,
})

const step = (type: 'STEP_STARTED' | 'STEP_FINISHED', stepName: string): ChatAgUiEvent => ({
	type,
	stepName,
})

describe('readAgUiActivity', () => {
	it('makes a tool call a line that runs, and its result ends it with a detail and a duration', () => {
		const log = fold(
			[
				step('STEP_STARTED', 'Search'),
				start('c1', 'search_flights', { timestamp: 1_000 }),
				result('c1', '3 flights', { timestamp: 3_500 }),
			],
			{ actor: 'Planner', formatTime: (time) => `t${time}` },
		)

		expect(log.events).toEqual([
			{
				id: 'c1',
				actor: 'Planner',
				text: 'search_flights',
				status: 'done',
				phase: 'Search',
				timestamp: 't1000',
				detail: '3 flights',
				duration: 2_500,
			},
		])

		expect(log.calls).toEqual({})
	})

	it('gives the text through describe, with the arguments once they are complete', () => {
		const describe: ChatAgUiActivityOptions['describe'] = (subject) =>
			subject.kind === 'call' ? `${subject.name} ${subject.args ?? '…'}` : subject.reason

		const running = fold(
			[start('c1', 'search'), { type: 'TOOL_CALL_ARGS', toolCallId: 'c1', delta: '{"q":1}' }],
			{
				describe,
			},
		)

		expect(running.events[0]?.text).toBe('search …')

		const ended = readAgUiActivity(
			running,
			{ type: 'TOOL_CALL_END', toolCallId: 'c1' },
			{ describe },
		)

		expect(ended.events[0]?.text).toBe('search {"q":1}')
	})

	it('takes the phase from the step that started last and is still open', () => {
		const log = fold([
			step('STEP_STARTED', 'Plan'),
			step('STEP_STARTED', 'Search'),
			start('a', 'one'),
			step('STEP_FINISHED', 'Search'),
			start('b', 'two'),
			step('STEP_FINISHED', 'Plan'),
			start('c', 'three'),
		])

		expect(log.events.map((event) => event.phase)).toEqual(['Search', 'Plan', undefined])
	})

	it('gives each subagent the lowest free lane, and its name as the actor', () => {
		const log = fold([
			{ type: 'SUBAGENT_STARTED', subagentRunId: 'r1', name: 'Tester' },
			{ type: 'SUBAGENT_STARTED', subagentRunId: 'r2', name: 'Linter' },
			start('a', 'test', { subagentRunId: 'r1' }),
			start('b', 'lint', { subagentRunId: 'r2' }),
			{ type: 'SUBAGENT_FINISHED', subagentRunId: 'r1' },
			{ type: 'SUBAGENT_STARTED', subagentRunId: 'r3', name: 'Writer' },
			start('c', 'write', { subagentRunId: 'r3' }),
		])

		expect(log.events.map(({ actor, lane }) => [actor, lane])).toEqual([
			['Tester', 1],
			['Linter', 2],
			['Writer', 1],
		])
	})

	it('fails the lines that run of a subagent that errs, and no other line', () => {
		const log = fold([
			{ type: 'SUBAGENT_STARTED', subagentRunId: 'r1', name: 'Tester' },
			start('a', 'test', { subagentRunId: 'r1' }),
			start('b', 'plan'),
			{ type: 'SUBAGENT_ERROR', subagentRunId: 'r1', message: 'crashed' },
		])

		expect(log.events.map((event) => event.status)).toEqual(['failed', 'running'])

		expect(log.subagents).toEqual({})
	})

	it('asks on the line of a tool call that an interrupt names, and gives the resume entry of the answer', () => {
		const asked = fold([
			start('c1', 'deploy'),
			{
				type: 'RUN_FINISHED',
				outcome: {
					type: 'interrupt',
					interrupts: [
						{ id: 'i1', reason: 'tool_approval', message: 'Deploy now?', toolCallId: 'c1' },
					],
				},
			},
		])

		expect(asked.events[0]?.quote).toEqual({ text: 'Deploy now?', decision: 'pending' })

		const { log, resume } = decideAgUiActivity(asked, 'c1', 'declined')

		expect(resume).toEqual({ interruptId: 'i1', status: 'resolved', payload: { approved: false } })

		expect(log.events[0]?.quote?.decision).toBe('declined')

		expect(decideAgUiActivity(log, 'c1', 'approved')).toEqual({ log, resume: undefined })
	})

	it('adds a line for an interrupt with no tool call', () => {
		const log = fold([
			{
				type: 'RUN_FINISHED',
				outcome: { type: 'interrupt', interrupts: [{ id: 'i1', reason: 'confirm' }] },
			},
		])

		expect(log.events).toEqual([
			{ id: 'i1', text: 'confirm', quote: { text: 'confirm', decision: 'pending' } },
		])

		expect(decideAgUiActivity(log, 'i1', 'approved').resume?.interruptId).toBe('i1')
	})

	it('fails each line that runs at a cancel or a run error, and keeps a call of the client at a success', () => {
		const calls = [start('a', 'one'), start('b', 'two')]

		const statuses = (end: ChatAgUiEvent) =>
			fold([...calls, end]).events.map((event) => event.status)

		expect(statuses({ type: 'RUN_FINISHED', outcome: { type: 'cancelled' } })).toEqual([
			'failed',
			'failed',
		])

		expect(statuses({ type: 'RUN_ERROR', message: 'boom' })).toEqual(['failed', 'failed'])

		expect(statuses({ type: 'RUN_FINISHED', outcome: { type: 'success' } })).toEqual([
			'running',
			'running',
		])
	})

	it('gives the same log for an event that it does not read', () => {
		const log = fold([start('a', 'one')])

		expect(
			readAgUiActivity(log, { type: 'TEXT_MESSAGE_CONTENT', messageId: 'm', delta: 'hi' }),
		).toBe(log)

		expect(readAgUiActivity(log, start('a', 'again'))).toBe(log)
	})
})
