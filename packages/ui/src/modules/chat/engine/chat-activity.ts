import type { ChatToolStatus } from './chat-content/types'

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
	 * A message of the agent under the line, as GitHub-flavored Markdown, such
	 * as the question that it asked before a deploy. `decision` records the
	 * answer of the reader to it.
	 */
	quote?: { text: string; decision?: 'approved' | 'declined' }
}

/**
 * A run of events with the same phase. `id` is the id of its first event,
 * which names the group, because a group holds at least one event.
 *
 * @internal
 */
export type ChatActivityGroup = {
	id: string
	phase: string | undefined
	events: ChatActivityEvent[]
}

/**
 * Splits the events into runs of the same phase, in order. A phase that
 * comes back after another phase starts a new group, because the log tells
 * the work in the order that it happened.
 *
 * @internal
 */
export function toActivityGroups(events: readonly ChatActivityEvent[]): ChatActivityGroup[] {
	const groups: ChatActivityGroup[] = []

	for (const event of events) {
		const last = groups.at(-1)

		if (last !== undefined && last.phase === event.phase) {
			last.events.push(event)
		} else {
			groups.push({ id: event.id, phase: event.phase, events: [event] })
		}
	}

	return groups
}
