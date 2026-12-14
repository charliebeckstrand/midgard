import { defineMessage } from '../../../primitives/intl/intl-messages'
import type { IntlShape, TypedMessageDescriptor } from '../../../primitives/intl/types'
import type { ChatToolStatus } from './chat-content/types'

/**
 * The lines that a change added and removed, in words: the text of a `diff`
 * run for a screen reader.
 *
 * @internal
 */
export const activityDiff: TypedMessageDescriptor<{ added: number; removed: number }> =
	defineMessage<{ added: number; removed: number }>({
		id: 'ui.chat.activity.diff',
		defaultMessage:
			'{added, plural, one {# line added} other {# lines added}}, {removed, plural, one {# line removed} other {# lines removed}}',
		description: 'The lines that a change added and removed, for a screen reader.',
	})

/**
 * One piece of the sentence of a {@link ChatActivityEvent}: prose, or a
 * marked piece of the prose. `kind` names the piece, and the kinds are closed for the reason
 * that the kinds of a part are.
 *
 * - `ref` names a thing that the work touched, such as a pull request or a
 *   file, after its icon. With `href`, the name is a link.
 * - `diff` counts the lines that a change added and removed, as `+6 −2`.
 * - `result` says how a step ended, in the words of the caller, such as
 *   `4 of 12 failed`. `status` sets its hue.
 */
export type ChatActivityRun =
	| string
	| {
			kind: 'ref'
			/** The kind of thing, which sets its icon. */
			icon: 'pull-request' | 'branch' | 'commit' | 'file'
			label: string
			href?: string
	  }
	| { kind: 'diff'; added: number; removed: number }
	| { kind: 'result'; status: ChatToolStatus; label: string }

/**
 * The answer of the reader to a quote of an agent: `pending` while the agent
 * waits for it, then `approved` or `declined`.
 */
export type ChatActivityDecision = 'pending' | 'approved' | 'declined'

/**
 * One thing that an agent did, as a line of an activity log: who did it, what
 * they did, and when.
 *
 * @remarks
 * The event is JSON, with no function and no node, as a part of a message is.
 * An agent can thus send it, and a store can keep it.
 */
export type ChatActivityEvent = {
	/** Names the event in its log. It is the React key of its row. */
	id: string
	/** Who did it, such as `Builder`. Absent for a line with no actor, such as `Deployed`. */
	actor?: string
	/** What they did: the sentence after the actor. */
	text: string | ChatActivityRun[]
	/**
	 * When it happened, as the caller formats it, as for
	 * `ChatMessageData.timestamp`.
	 */
	timestamp?: string
	/**
	 * How the step ended. The node of the row on the rail takes its icon, its
	 * hue, and its name. Absent draws a plain dot for a thing that happened.
	 */
	status?: ChatToolStatus
	/**
	 * The phase of the work, such as `Test` or `Ship`. A run of events with the
	 * same phase is one group under the name of the phase.
	 */
	phase?: string
	/**
	 * The lane of the event, a whole number from `0`. `0`, the default, is the
	 * main rail. A higher lane is a branch of work beside it, such as a test
	 * shard. A branch turns out of the main rail at its first event. Each open
	 * branch turns back into the main rail at the next event on lane `0`. A
	 * branch that is still open at the end of the log runs to the bottom.
	 * The log draws one column for each lane that its events use, in the order
	 * of the numbers, so a gap between two numbers draws no column. A value
	 * that is not a whole number from `0` is the main rail.
	 */
	lane?: number
	/**
	 * The time that the step took, in milliseconds, for a step that ended. The
	 * row shows it under the time, in its two largest units, such as `2m 14s`.
	 * A step that runs has no duration: a clock that ticks would change the
	 * server markup at hydration.
	 */
	duration?: number
	/**
	 * What lies behind the line, as GitHub-flavored Markdown, such as the names
	 * of the tests that failed. The row shows it on a press of its Details
	 * button, as the detail of a tool step (`ChatToolPart.detail`).
	 */
	detail?: string
	/**
	 * A message of the agent under the line, as GitHub-flavored Markdown, such
	 * as the question that it asked before a deploy. `decision` is the answer
	 * of the reader to it. `pending` asks the reader now: the row shows
	 * Approve and Decline, and the `onDecide` of the log gets the answer. The
	 * owner writes the answer on the event, and the row records it.
	 */
	quote?: { text: string; decision?: ChatActivityDecision }
}

/**
 * What one lane draws in a row of the log, from the top of the row to its
 * bottom.
 *
 * - `above` is how the lane comes in from the top of the row to the level of
 *   the node. It is `none`, a straight `rail`, a `fork` out of the main
 *   rail, or a `merge` into the main rail.
 * - `node` is true on the lane of the event of the row.
 * - `below` is true when the lane goes on from the level of the node to the
 *   next row.
 *
 * @internal
 */
export type ChatActivityLane = {
	above: 'none' | 'rail' | 'fork' | 'merge'
	node: boolean
	below: boolean
}

/** One row of the log: an event, and what each lane draws beside it. @internal */
export type ChatActivityRow = {
	event: ChatActivityEvent
	lanes: ChatActivityLane[]
}

/**
 * A run of events with the same phase. `id` is the id of its first event,
 * which names the group, because a group holds at least one event. `name`
 * gives what each lane draws beside the name of the phase. `start` is the
 * index of the first item of the group in the items of the log (see
 * {@link activityItemKeys}).
 *
 * @remarks
 * A group is `finished` when no step of it runs and no quote of it waits for
 * the reader. Only a finished group with a phase can be `collapsed`. The
 * rows of a collapsed group are not items of the log, and the name of its
 * phase shows where each lane goes.
 *
 * @internal
 */
export type ChatActivityGroup = {
	id: string
	phase: string | undefined
	name: ChatActivityLane[]
	finished: boolean
	collapsed: boolean
	start: number
	rows: ChatActivityRow[]
}

/**
 * The column of each event, in the order of `events`. The event comes from
 * the wire, so a `lane` that is not a whole number from `0` reads as the main
 * rail. The other lanes take the columns from `1`, in the order of their
 * numbers, so a lane number does not set the width of the log.
 *
 * @internal
 */
function toColumns(events: readonly ChatActivityEvent[]): number[] {
	const lanes = events.map(({ lane }) =>
		lane !== undefined && Number.isInteger(lane) && lane > 0 ? lane : 0,
	)

	const order = [...new Set(lanes)].filter((lane) => lane > 0).sort((a, b) => a - b)

	const columns = new Map(order.map((lane, at) => [lane, at + 1]))

	return lanes.map((lane) => columns.get(lane) ?? 0)
}

const NONE: ChatActivityLane = { above: 'none', node: false, below: false }

/**
 * What the lane `column` draws in the row of an event in the column `at`.
 * `into` gives, for each lane, whether its rail comes down into the row, and
 * `last` is true for the last row of the log.
 *
 * @remarks
 * The lane of the event draws the node. When no rail comes into it, it turns
 * out of the main rail, or starts at the node when the main rail is not there
 * yet. On the main rail, each open branch turns into the node. On a branch,
 * the main rail and each open branch run through the row.
 */
function toLane(
	column: number,
	at: number,
	into: readonly boolean[],
	last: boolean,
): ChatActivityLane {
	const enters = into[column] === true

	if (column === at) {
		const below = at > 0 || !last

		if (enters) return { above: 'rail', node: true, below }

		return { above: column > 0 && into[0] === true ? 'fork' : 'none', node: true, below }
	}

	if (at === 0) return enters ? { above: 'merge', node: false, below: false } : NONE

	if (column > 0 && !enters) return NONE

	return { above: enters ? 'rail' : 'none', node: false, below: true }
}

/**
 * What the lane `column` draws beside the name of a phase. `through` and
 * `out` give, for each lane, whether its rail comes into the group and goes
 * on past it.
 *
 * @remarks
 * Beside the name of an open group, each rail that comes into the group runs
 * through. A collapsed group hides its rows, so its name shows what the rows
 * did to each lane: a rail that ends in the group stops at the name, and a
 * rail that starts in the group starts there. A branch that starts in the
 * group forks from the main rail, and a branch that ends in the group merges
 * into it.
 */
function toNameLane(
	column: number,
	through: readonly boolean[],
	out: readonly boolean[],
	collapsed: boolean,
): ChatActivityLane {
	const enters = through[column] === true

	if (!collapsed) return { above: enters ? 'rail' : 'none', node: false, below: enters }

	const leaves = out[column] === true

	// A turn starts on the main rail at the top of the name. The main rail
	// comes into each group that a branch comes into, so only a fork can lack
	// it, in a group where the main rail starts too.
	if (column > 0 && enters !== leaves && through[0] === true) {
		return { above: enters ? 'merge' : 'fork', node: false, below: leaves }
	}

	return { above: enters ? 'rail' : 'none', node: false, below: leaves }
}

/**
 * Splits the events into runs of the same phase, in order, and gives each
 * row what each lane draws. A phase that comes back after another phase
 * starts a new group, because the log tells the work in the order that it
 * happened. `collapsed` holds the ids of the groups that the reader
 * collapsed. A group in it that is not finished draws open. While the work
 * is `running`, the last group is not finished, because more events can
 * come into it.
 *
 * @remarks
 * Each row has one entry for each lane of the whole log, so each row is as
 * wide as the others. The main rail runs while a branch is open. Each row
 * holds all of its rail, so the rows need no shared layer to draw it.
 *
 * @internal
 */
export function toActivityGroups(
	events: readonly ChatActivityEvent[],
	collapsed: ReadonlySet<string> = new Set(),
	running = false,
): ChatActivityGroup[] {
	const columns = toColumns(events)

	const count = columns.reduce((most, column) => Math.max(most, column), 0) + 1

	// The runs of the same phase, with the lanes that come into each and go
	// on past it.
	const runs: {
		id: string
		phase: string | undefined
		through: boolean[]
		out: boolean[]
		rows: ChatActivityRow[]
	}[] = []

	// For each lane, whether its rail comes down into the next row.
	let into: boolean[] = Array.from({ length: count }, () => false)

	for (const [index, event] of events.entries()) {
		const last = index === events.length - 1

		const lanes = into.map((_, column) => toLane(column, columns[index] ?? 0, into, last))

		let run = runs.at(-1)

		if (run === undefined || run.phase !== event.phase) {
			run = { id: event.id, phase: event.phase, through: into, out: into, rows: [] }

			runs.push(run)
		}

		run.rows.push({ event, lanes })

		into = lanes.map((each) => each.below)

		run.out = into
	}

	// The count of the items before the next group: the names and the rows.
	let items = 0

	return runs.map(({ id, phase, through, out, rows }, index) => {
		const finished =
			!(running && index === runs.length - 1) &&
			rows.every(({ event }) => event.status !== 'running' && !activityAsks(event))

		const shut = phase !== undefined && finished && collapsed.has(id)

		const start = items

		items += (phase === undefined ? 0 : 1) + (shut ? 0 : rows.length)

		return {
			id,
			phase,
			name: through.map((_, column) => toNameLane(column, through, out, shut)),
			finished,
			collapsed: shut,
			start,
			rows,
		}
	})
}

/**
 * The key of each item of the log, in order: the name of the phase of a
 * group, if it has one, and then each row of the group. A window of the log
 * counts these items, and keeps the height of each item under its key. The
 * rows of a collapsed group are not items. A row takes the id of its event,
 * and a name takes the id of its group after a prefix.
 *
 * @internal
 */
export function activityItemKeys(groups: readonly ChatActivityGroup[]): string[] {
	return groups.flatMap((group) => [
		...(group.phase === undefined ? [] : [`phase:${group.id}`]),
		...(group.collapsed ? [] : group.rows.map((row) => row.event.id)),
	])
}

/**
 * What a log last showed for each event, by its id: the status of the event,
 * and whether its quote waited for the reader. {@link activityNews} reads it
 * and gives the next one.
 *
 * @internal
 */
export type ChatActivitySeen = ReadonlyMap<
	string,
	{ status: ChatToolStatus | undefined; asks: boolean }
>

/** Whether the quote of `event` waits for the answer of the reader. @internal */
export function activityAsks(event: ChatActivityEvent): boolean {
	return event.quote?.decision === 'pending'
}

/**
 * The events that a reader needs to hear about since `seen`, in the order of
 * the log, and what the log shows now.
 *
 * @remarks
 * An event is news when it shows an end (`done` or `failed`) that `seen` does
 * not hold for it, as a step that ended, or when its quote starts to wait for
 * the reader. A plain event and a running step are not news, because a log of
 * a busy agent gets many of them a second, and a live region that read each
 * one would drown the ends and the asks.
 *
 * @internal
 */
export function activityNews(
	seen: ChatActivitySeen,
	events: readonly ChatActivityEvent[],
): { news: ChatActivityEvent[]; seen: ChatActivitySeen } {
	const news = events.filter((event) => {
		const last = seen.get(event.id)

		const ended = event.status === 'done' || event.status === 'failed'

		return (ended && last?.status !== event.status) || (activityAsks(event) && last?.asks !== true)
	})

	return {
		news,
		seen: new Map(
			events.map((event) => [event.id, { status: event.status, asks: activityAsks(event) }]),
		),
	}
}

/** The units of a duration, from the largest, with their length in milliseconds. @internal */
const DURATION_UNITS = [
	['hour', 3_600_000],
	['minute', 60_000],
	['second', 1000],
] as const

/**
 * The words of a duration: the two largest units that it holds, such as
 * `2m 14s` (`narrow`) or `2 minutes, 14 seconds` (`long`). The time rounds
 * to the smaller unit that shows, so 1 h 1 min 59 s is `1h 2m`. A duration
 * under a second is in milliseconds. A unit of zero after the first unit does
 * not show, so two minutes are `2m`.
 *
 * @remarks
 * The number of each unit comes from `formatNumber` with its unit, and
 * `formatList` with the `unit` type joins them. That is the method of
 * `Intl.DurationFormat`, which the browsers of the floor do not all have.
 *
 * @internal
 */
export function formatActivityDuration(
	intl: IntlShape,
	ms: number,
	style: 'narrow' | 'long',
): string {
	const unit = (value: number, name: string) =>
		intl.formatNumber(value, { style: 'unit', unit: name, unitDisplay: style })

	const time = Math.max(0, ms)

	// A time that rounds to a whole second or more goes to the seconds, so
	// 999.6 ms is 1 s, as 59.6 s is 1 min.
	if (Math.round(time) < 1000) return unit(Math.round(time), 'millisecond')

	// The largest unit that the time holds, and the smaller unit that shows
	// after it, which the time rounds to.
	const seconds = Math.round(time / 1000) * 1000

	const largest = DURATION_UNITS.findIndex(([, length]) => seconds >= length)

	const [, step] = DURATION_UNITS[Math.min(largest + 1, DURATION_UNITS.length - 1)] ?? [
		'second',
		1000,
	]

	let rest = Math.round(time / step) * step

	const parts = DURATION_UNITS.map(([name, length]) => {
		const value = Math.floor(rest / length)

		rest -= value * length

		return { name, value }
	})

	const first = parts.findIndex((part) => part.value > 0)

	const shown = parts.slice(first, first + 2).filter((part, at) => at === 0 || part.value > 0)

	return intl.formatList(
		shown.map((part) => unit(part.value, part.name)),
		{ type: 'unit', style },
	)
}
