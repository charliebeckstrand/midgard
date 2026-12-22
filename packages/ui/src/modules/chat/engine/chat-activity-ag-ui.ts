/**
 * The adapter between a `ChatActivity` and an agent that speaks AG-UI: the
 * events of a run become the events of an activity log, and the answer of the
 * reader to an interrupt becomes the resume entry of the next run.
 *
 * The types are structural, as in `chat-ag-ui.ts`, so the module takes no
 * dependency on `@ag-ui/core`. The fold reads the same events that
 * `fromAgUiEvents` reads, and the two do not share state.
 */

import { isRecord } from '../../../utilities/is-record'
import type { ChatActivityDecision, ChatActivityEvent } from './chat-activity'
import type { ChatAgUiEvent } from './chat-ag-ui'

/** A tool call of a {@link ChatAgUiActivity} that has no result yet. */
export type ChatAgUiCall = {
	/** The name of the tool. */
	name: string
	/** The arguments so far, as JSON text. */
	args: string
	/** The time of `TOOL_CALL_START`, in milliseconds, when the event gives one. */
	start: number | undefined
	/** The subagent that made the call, if a subagent made it. */
	subagent: string | undefined
}

/**
 * The activity log of an AG-UI run so far: give `events` to a
 * `ChatActivity`, and keep the whole log in state. It is JSON, so a store can
 * keep it and the next run can go on from it.
 */
export type ChatAgUiActivity = {
	events: ChatActivityEvent[]
	/** The tool calls with no result yet, by the id of the call. */
	calls: Record<string, ChatAgUiCall>
	/** The names of the open steps, in the order that they started. */
	steps: string[]
	/**
	 * The lane and the name of each subagent of the run, by its
	 * `subagentRunId`, and whether it is still open. A subagent that ended
	 * keeps its name, because an interrupt can name it at the end of the run.
	 */
	subagents: Record<string, { lane: number; name: string; open: boolean }>
	/**
	 * The id of each interrupt of the last run, by the id of the event whose
	 * quote asks it. An answered interrupt stays until the next run starts.
	 */
	interrupts: Record<string, string>
	/**
	 * Whether a run started and did not end yet. Give it to `ChatActivity` as
	 * `running`.
	 */
	running: boolean
}

/** What a line of the log tells: a tool call, or an interrupt with no tool call. */
export type ChatAgUiActivitySubject =
	| {
			kind: 'call'
			/** The name of the tool. */
			name: string
			/** The arguments as JSON text, after `TOOL_CALL_END`. */
			args: string | undefined
	  }
	| {
			kind: 'interrupt'
			/** The category of the interrupt, such as `tool_approval`. */
			reason: string
	  }

/** Options for {@link readAgUiActivity}. */
export type ChatAgUiActivityOptions = {
	/** The actor of an event of the agent of the run. A subagent is the actor of its own events. */
	actor?: string
	/**
	 * Gives the text of a line in the words of the app, such as `searched the
	 * flights` for a call to `search_flights`. With no `describe`, the line
	 * is the name of the tool, or the reason of the interrupt.
	 */
	describe?: (subject: ChatAgUiActivitySubject) => ChatActivityEvent['text']
	/**
	 * Gives the `timestamp` of an event from the `timestamp` of its AG-UI
	 * event, in milliseconds. A time of day depends on the reader, so the
	 * fold gives no time without it.
	 */
	formatTime?: (time: number) => string
}

/** The resume entry that answers an interrupt in the `resume` of the next `RunAgentInput`. */
export type ChatAgUiResume = {
	interruptId: string
	status: 'resolved'
	payload: { approved: boolean }
}

/** A log with no events, where a run starts. */
export const AG_UI_ACTIVITY_START: ChatAgUiActivity = {
	events: [],
	calls: {},
	steps: [],
	subagents: {},
	interrupts: {},
	running: false,
}

/** Reads one event, and gives the next log. @internal */
type Reader = (
	log: ChatAgUiActivity,
	event: ChatAgUiEvent,
	options: ChatAgUiActivityOptions,
) => ChatAgUiActivity

/** The time of an event, in milliseconds, when it gives one. @internal */
function readTime({ timestamp }: ChatAgUiEvent): number | undefined {
	return typeof timestamp === 'number' && Number.isFinite(timestamp) ? timestamp : undefined
}

/** The log with each event that `change` gives for the ids in `ids`. @internal */
function withEvents(
	log: ChatAgUiActivity,
	ids: ReadonlySet<string>,
	change: (event: ChatActivityEvent) => ChatActivityEvent,
): ChatActivityEvent[] {
	return log.events.map((event) => (ids.has(event.id) ? change(event) : event))
}

/** The log without the calls in `ids`, each ended with `status` at the time of `event`. @internal */
function endCalls(
	log: ChatAgUiActivity,
	ids: readonly string[],
	status: 'done' | 'failed',
	event: ChatAgUiEvent,
	detail?: string,
): ChatAgUiActivity {
	if (ids.length === 0) return log

	const time = readTime(event)

	const calls = withoutKeys(log.calls, ids)

	const events = withEvents(log, new Set(ids), (each) => {
		const start = log.calls[each.id]?.start

		return {
			...each,
			status,
			...(detail === undefined ? {} : { detail }),
			...(start === undefined || time === undefined ? {} : { duration: Math.max(0, time - start) }),
		}
	})

	return { ...log, events, calls }
}

/** The record `record` without the keys in `keys`. @internal */
function withoutKeys<T>(record: Record<string, T>, keys: readonly string[]): Record<string, T> {
	return Object.fromEntries(Object.entries(record).filter(([key]) => !keys.includes(key)))
}

/** The lowest lane from `1` that no open subagent holds. @internal */
function freeLane(log: ChatAgUiActivity): number {
	const taken = new Set(
		Object.values(log.subagents)
			.filter(({ open }) => open)
			.map(({ lane }) => lane),
	)

	let lane = 1

	while (taken.has(lane)) lane++

	return lane
}

/**
 * Where a new line of the log goes: its actor and its lane, from the
 * `subagentRunId` of the AG-UI event, the phase of the open step, and the
 * time of the event.
 *
 * @internal
 */
function getPlace(
	log: ChatAgUiActivity,
	event: ChatAgUiEvent,
	subagent: unknown,
	options: ChatAgUiActivityOptions,
): Pick<ChatActivityEvent, 'actor' | 'lane' | 'phase' | 'timestamp'> {
	const known = typeof subagent === 'string' ? log.subagents[subagent] : undefined

	const time = readTime(event)

	const phase = log.steps.at(-1)

	return {
		...(known === undefined ? {} : { lane: known.lane }),
		...(known === undefined && options.actor === undefined
			? {}
			: { actor: known?.name ?? options.actor }),
		...(phase === undefined ? {} : { phase }),
		...(time === undefined || options.formatTime === undefined
			? {}
			: { timestamp: options.formatTime(time) }),
	}
}

/** The text of a line, in the words of the app. @internal */
function describe(subject: ChatAgUiActivitySubject, options: ChatAgUiActivityOptions) {
	return options.describe?.(subject) ?? (subject.kind === 'call' ? subject.name : subject.reason)
}

/** A tool call starts a line that runs. @internal */
const startCall: Reader = (log, event, options) => {
	const { toolCallId: id, toolCallName: name, subagentRunId } = event

	if (typeof id !== 'string' || typeof name !== 'string' || id in log.calls) return log

	const line: ChatActivityEvent = {
		id,
		...getPlace(log, event, subagentRunId, options),
		text: describe({ kind: 'call', name, args: undefined }, options),
		status: 'running',
	}

	const subagent = typeof subagentRunId === 'string' ? subagentRunId : undefined

	return {
		...log,
		events: [...log.events, line],
		calls: { ...log.calls, [id]: { name, args: '', start: readTime(event), subagent } },
	}
}

/** Arguments join an open call. @internal */
const addArgs: Reader = (log, { toolCallId: id, delta }) => {
	if (typeof id !== 'string' || typeof delta !== 'string') return log

	const call = log.calls[id]

	if (call === undefined) return log

	return { ...log, calls: { ...log.calls, [id]: { ...call, args: call.args + delta } } }
}

/** The arguments of a call are complete, so `describe` can read them. @internal */
const endArgs: Reader = (log, { toolCallId: id }, options) => {
	if (typeof id !== 'string' || options.describe === undefined) return log

	const call = log.calls[id]

	if (call === undefined) return log

	const text = describe({ kind: 'call', name: call.name, args: call.args }, options)

	return { ...log, events: withEvents(log, new Set([id]), (event) => ({ ...event, text })) }
}

/** The result of a call ends its line as done, with the result as its detail. @internal */
const readResult: Reader = (log, event) => {
	const { toolCallId: id, content } = event

	if (typeof id !== 'string' || !(id in log.calls)) return log

	return endCalls(log, [id], 'done', event, typeof content === 'string' ? content : undefined)
}

/** A step opens, and names the phase of the lines that start in it. @internal */
const startStep: Reader = (log, { stepName }) =>
	typeof stepName === 'string' ? { ...log, steps: [...log.steps, stepName] } : log

/** A step closes. Steps can overlap, so the last open step of the name closes. @internal */
const endStep: Reader = (log, { stepName }) => {
	const at = typeof stepName === 'string' ? log.steps.lastIndexOf(stepName) : -1

	return at === -1 ? log : { ...log, steps: log.steps.toSpliced(at, 1) }
}

/** A subagent takes the lowest free lane, and its name is the actor of its lines. @internal */
const startSubagent: Reader = (log, { subagentRunId: run, name }) => {
	if (typeof run !== 'string' || run in log.subagents) return log

	const label = typeof name === 'string' ? name : run

	const subagent = { lane: freeLane(log), name: label, open: true }

	return { ...log, subagents: { ...log.subagents, [run]: subagent } }
}

/** A subagent ends, and frees its lane. An error fails its lines that run. @internal */
const endSubagent =
	(failed: boolean): Reader =>
	(log, event) => {
		const { subagentRunId: run } = event

		const subagent = typeof run === 'string' ? log.subagents[run] : undefined

		if (typeof run !== 'string' || subagent === undefined || !subagent.open) return log

		const subagents = { ...log.subagents, [run]: { ...subagent, open: false } }

		const open = Object.keys(log.calls).filter((id) => log.calls[id]?.subagent === run)

		const next = failed ? endCalls(log, open, 'failed', event) : log

		return { ...next, subagents }
	}

/**
 * A run starts with no step, no subagent, and no interrupt of its own. A
 * resumed run has the answers to the interrupts of the last run. A run that
 * starts with no answer drops the interrupts, so their quotes no longer ask.
 * A call with no result, such as a call to a tool of the client, runs on.
 *
 * @internal
 */
const startRun: Reader = (log) => ({
	...log,
	events: withEvents(log, new Set(Object.keys(log.interrupts)), (event) =>
		event.quote?.decision === 'pending' ? { ...event, quote: { text: event.quote.text } } : event,
	),
	steps: [],
	subagents: {},
	interrupts: {},
	running: true,
})

/** The log with no run going on. It is `log` itself when no run goes on. @internal */
function endRun(log: ChatAgUiActivity): ChatAgUiActivity {
	return log.running ? { ...log, running: false } : log
}

/** Each line that runs fails, as when the reader stops a reply. @internal */
const failAll: Reader = (log, event) => endCalls(log, Object.keys(log.calls), 'failed', event)

/**
 * An interrupt asks the reader. When it names a tool call, the line of the
 * call asks. Otherwise a new line asks.
 *
 * @internal
 */
function ask(
	log: ChatAgUiActivity,
	interrupt: unknown,
	event: ChatAgUiEvent,
	options: ChatAgUiActivityOptions,
): ChatAgUiActivity {
	if (!isRecord(interrupt) || typeof interrupt.id !== 'string') return log

	const { id, reason, message, toolCallId, subagentRunId } = interrupt

	const subject = typeof reason === 'string' ? reason : id

	const quote = {
		text: typeof message === 'string' ? message : subject,
		decision: 'pending' as const,
	}

	const target = typeof toolCallId === 'string' && log.events.some((each) => each.id === toolCallId)

	if (target) {
		return {
			...log,
			events: withEvents(log, new Set([toolCallId]), (each) => ({ ...each, quote })),
			interrupts: { ...log.interrupts, [toolCallId]: id },
		}
	}

	const line: ChatActivityEvent = {
		id,
		...getPlace(log, event, subagentRunId, options),
		text: describe({ kind: 'interrupt', reason: subject }, options),
		quote,
	}

	return { ...log, events: [...log.events, line], interrupts: { ...log.interrupts, [id]: id } }
}

/**
 * The run ends. An interrupt asks the reader, and a cancel fails each line
 * that runs. At a success, a call with no result, such as a call to a tool of
 * the client, runs on.
 *
 * @internal
 */
const finishRun: Reader = (current, event, options) => {
	const log = endRun(current)

	const { outcome } = event

	if (!isRecord(outcome)) return log

	if (outcome.type === 'cancelled') return failAll(log, event, options)

	if (outcome.type !== 'interrupt' || !Array.isArray(outcome.interrupts)) return log

	return outcome.interrupts.reduce<ChatAgUiActivity>(
		(next, interrupt) => ask(next, interrupt, event, options),
		log,
	)
}

/** The reader of each event that the fold reads, by its type. @internal */
const READERS: ReadonlyMap<string, Reader> = new Map([
	['TOOL_CALL_START', startCall],
	['TOOL_CALL_ARGS', addArgs],
	['TOOL_CALL_END', endArgs],
	['TOOL_CALL_RESULT', readResult],
	['STEP_STARTED', startStep],
	['STEP_FINISHED', endStep],
	['SUBAGENT_STARTED', startSubagent],
	['SUBAGENT_FINISHED', endSubagent(false)],
	['SUBAGENT_ERROR', endSubagent(true)],
	['RUN_STARTED', startRun],
	['RUN_FINISHED', finishRun],
	['RUN_ERROR', (log, event, options) => failAll(endRun(log), event, options)],
])

/**
 * The next activity log of an AG-UI run, after one event: keep the log in
 * state, and give its `events` and `running` to a `ChatActivity`. Start from
 * {@link AG_UI_ACTIVITY_START}.
 *
 * @remarks
 * The fold is pure, and gives `log` itself for an event that it does not
 * read. Fold each run into the same log, from its `RUN_STARTED`. The log is
 * `running` from a `RUN_STARTED` to the end of the run.
 *
 * - A tool call is a line that runs, under the id of the call. Its result
 *   ends the line as `done`, with the content as its detail. When both events
 *   give a `timestamp`, the line gets its `duration`.
 * - A step is a phase. The phase of a line is the step that started last and
 *   is still open.
 * - A subagent is a lane: the lowest lane from `1` that no open subagent
 *   holds. Its name is the actor of the lines with its `subagentRunId`. An
 *   error of the subagent fails its lines that run.
 * - An interrupt at the end of the run is a quote that waits for the reader.
 *   An interrupt with a `toolCallId` asks on the line of the call. Each other
 *   interrupt adds a line under its own id. Answer it with
 *   {@link decideAgUiActivity}, and give the answers to the next run with
 *   {@link toAgUiResume}. A quote with no answer when the next run starts
 *   keeps its text and no longer waits.
 * - A cancel and a `RUN_ERROR` fail each line that runs.
 *
 * The fold reads no other event. Text messages belong to the transcript,
 * through `fromAgUiEvents`.
 *
 * @example
 *   for await (const event of events) setLog((log) => readAgUiActivity(log, event, { actor: 'Planner' }))
 */
export function readAgUiActivity(
	log: ChatAgUiActivity,
	event: ChatAgUiEvent,
	options: ChatAgUiActivityOptions = {},
): ChatAgUiActivity {
	return READERS.get(event.type)?.(log, event, options) ?? log
}

/**
 * Writes the answer of the reader on a quote of the log that waits: give it
 * to the `onDecide` of the log. It gives `log` itself for an event that asks
 * nothing.
 *
 * @example
 *   onDecide={(id, decision) => {
 *     const next = decideAgUiActivity(log, id, decision)
 *     setLog(next)
 *     const resume = toAgUiResume(next)
 *     if (resume) runAgent({ resume })
 *   }}
 */
export function decideAgUiActivity(
	log: ChatAgUiActivity,
	eventId: string,
	decision: Exclude<ChatActivityDecision, 'pending'>,
): ChatAgUiActivity {
	const event = log.events.find((each) => each.id === eventId)

	if (!(eventId in log.interrupts) || event?.quote?.decision !== 'pending') return log

	return {
		...log,
		events: withEvents(log, new Set([eventId]), (each) =>
			each.quote === undefined ? each : { ...each, quote: { ...each.quote, decision } },
		),
	}
}

/**
 * The `resume` of the next `RunAgentInput`: one entry for each interrupt of
 * the last run. The function gives the entries only when the reader answered
 * each interrupt, because AG-UI rejects a resume that leaves one out. While
 * an interrupt waits, it gives `undefined`.
 *
 * @remarks
 * Each entry is `resolved`, and its payload is `{ approved }`, as
 * `toAgUiToolMessage` gives the answer to an action.
 */
export function toAgUiResume(log: ChatAgUiActivity): ChatAgUiResume[] | undefined {
	const answers = Object.entries(log.interrupts).map(([eventId, interruptId]) => ({
		interruptId,
		decision: log.events.find((event) => event.id === eventId)?.quote?.decision,
	}))

	const waits = answers.some(({ decision }) => decision !== 'approved' && decision !== 'declined')

	if (answers.length === 0 || waits) return undefined

	return answers.map(({ interruptId, decision }) => ({
		interruptId,
		status: 'resolved',
		payload: { approved: decision === 'approved' },
	}))
}
