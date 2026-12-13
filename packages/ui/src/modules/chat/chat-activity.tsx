'use client'

import { Check, File, GitBranch, GitCommitHorizontal, GitPullRequest, X } from 'lucide-react'
import type { CSSProperties, ComponentProps, ReactNode } from 'react'
import { useId } from 'react'
import { Icon } from '../../components/icon'
import { Link } from '../../components/link'
import { Markdown } from '../../components/markdown'
import { StatusDot } from '../../components/status'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { k } from '../../recipes/kata/chat-activity'
import { MESSAGE_HEADING_OFFSET } from './chat-constants'
import { TOOL_STATUS } from './chat-tool-status'
import type { ChatActivityEvent, ChatActivityLane, ChatActivityRun } from './engine/chat-activity'
import { toActivityGroups } from './engine/chat-activity'

const messages = defineMessages<{
	label: Record<never, never>
	count: { count: number }
	diff: { added: number; removed: number }
	approved: Record<never, never>
	declined: Record<never, never>
}>({
	label: {
		id: 'ui.chat.activity.label',
		defaultMessage: 'Activity',
		description: 'The name of the log of what an agent did.',
	},
	count: {
		id: 'ui.chat.activity.count',
		defaultMessage: '{count, plural, one {# event} other {# events}}',
		description: 'The number of events in the log of what an agent did.',
	},
	diff: {
		id: 'ui.chat.activity.diff',
		defaultMessage:
			'{added, plural, one {# line added} other {# lines added}}, {removed, plural, one {# line removed} other {# lines removed}}',
		description: 'The lines that a change added and removed, for a screen reader.',
	},
	approved: {
		id: 'ui.chat.activity.approved',
		defaultMessage: 'You approved',
		description: 'The record that the reader said yes to a request of an agent.',
	},
	declined: {
		id: 'ui.chat.activity.declined',
		defaultMessage: 'You declined',
		description: 'The record that the reader said no to a request of an agent.',
	},
})

/** The icon of a `ref`, by the kind of thing that it names. @internal */
const REF_ICON = {
	'pull-request': GitPullRequest,
	branch: GitBranch,
	commit: GitCommitHorizontal,
	file: File,
} as const

/** Props for {@link ChatActivity}. The `<section>` takes the rest. */
export type ChatActivityProps = Omit<ComponentProps<'section'>, 'title' | 'children'> & {
	/** The events, in the order that they happened. */
	events: ChatActivityEvent[]
	/** What the work was for, such as `Ship the pricing page`. The header shows it beside the name of the log. */
	title?: string
}

/**
 * A log of what an agent did, read as a story: one line for each event, on
 * a rail, in groups by phase.
 *
 * @remarks
 * A line names who acted and what they did. Its prose can mark a thing that
 * the work touched, the lines that a change added and removed, or how a step
 * ended. Under the line, a quote shows a message of the agent, and
 * the answer of the reader to it.
 *
 * The rail is part of each row, and the data gives each part of it: the
 * first event has no rail above its node. A rail stops below the last event
 * only when no branch is open there.
 * An event with a `lane` sits on a branch beside the main rail. The branch
 * turns out of the main rail at its first event, and turns back into the node
 * of the next event on the main rail. The server markup thus draws the final
 * rail, and hydration moves nothing.
 *
 * The node of an event with a `status` shows a check, a cross, or a pulse on
 * the soft fill of its hue. It carries the name of the status, as the dot of a
 * tool step does. The node of an event with no status is a small neutral dot
 * with no name.
 *
 * Each group is a list, named by its phase. The section is named by the
 * name of the log and the title.
 */
export function ChatActivity({ events, title, className, ...props }: ChatActivityProps) {
	const intl = useIntl()

	const id = useId()

	const slots = k()

	const groups = toActivityGroups(events)

	return (
		<section
			aria-labelledby={title === undefined ? `${id}-label` : `${id}-label ${id}-title`}
			{...props}
			data-slot="chat-activity"
			className={cn(slots.base, className)}
		>
			<header className={slots.header}>
				<span id={`${id}-label`} className={slots.label}>
					{intl.formatMessage(messages.label)}
				</span>
				{title !== undefined && (
					<span id={`${id}-title`} className={slots.title}>
						{title}
					</span>
				)}
				<span className={slots.count}>
					{intl.formatMessage(messages.count, { count: events.length })}
				</span>
			</header>
			{groups.map((group, groupIndex) => {
				const phaseId = `${id}-${groupIndex}`

				return (
					<div key={group.id}>
						{group.phase !== undefined && (
							<div id={phaseId} data-slot="chat-activity-phase" className={slots.phase}>
								<span aria-hidden className={slots.marker}>
									{group.through.map((shown, column) => (
										// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its column, and has no other id.
										<span key={column} className={slots.lane}>
											<span className={k({ edge: 'through', shown }).segment} />
										</span>
									))}
								</span>
								<span className={slots.phaseName}>{group.phase}</span>
							</div>
						)}
						<ol
							aria-labelledby={group.phase === undefined ? undefined : phaseId}
							className={slots.list}
						>
							{group.rows.map(({ event, lanes }) => (
								<ChatActivityItem key={event.id} event={event} lanes={lanes} />
							))}
						</ol>
					</div>
				)
			})}
		</section>
	)
}

/** Props for {@link ChatActivityItem}. @internal */
type ChatActivityItemProps = {
	event: ChatActivityEvent
	/** What each lane draws beside the event. */
	lanes: ChatActivityLane[]
}

/** The icon of the node of an event that ended. @internal */
const END_ICON = { done: Check, failed: X } as const

/** One row of a {@link ChatActivity}: the node on the rail, the line, the quote, and the time. @internal */
function ChatActivityItem({ event, lanes }: ChatActivityItemProps) {
	const intl = useIntl()

	const slots = k()

	const runs = typeof event.text === 'string' ? [event.text] : event.text

	return (
		<li data-slot="chat-activity-item" data-status={event.status} className={slots.item}>
			<span className={slots.marker}>
				{lanes.map((lane, column) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its column, and has no other id.
					<ChatActivityLaneView key={column} lane={lane} column={column}>
						<span className={k({ tone: event.status ?? 'plain' }).node}>
							<ChatActivityNode status={event.status} />
						</span>
					</ChatActivityLaneView>
				))}
			</span>
			<div className={slots.body}>
				<p className={slots.line}>
					{event.actor !== undefined && (
						<>
							<span className={slots.actor}>{event.actor}</span>{' '}
						</>
					)}
					{runs.map((run, runIndex) => (
						// biome-ignore lint/suspicious/noArrayIndexKey: the runs of a line are fixed in order, and a run has no id.
						<ChatActivityRunView key={runIndex} run={run} />
					))}
				</p>
				{event.quote !== undefined && (
					<>
						<div data-slot="chat-activity-quote" className={slots.quote}>
							<Markdown headingOffset={MESSAGE_HEADING_OFFSET}>{event.quote.text}</Markdown>
						</div>
						{event.quote.decision !== undefined && (
							<p className={slots.decision}>
								<Icon icon={event.quote.decision === 'approved' ? Check : X} size={14} />
								{intl.formatMessage(messages[event.quote.decision])}
							</p>
						)}
					</>
				)}
			</div>
			{event.timestamp !== undefined && <span className={slots.timestamp}>{event.timestamp}</span>}
		</li>
	)
}

/** Props for {@link ChatActivityLaneView}. @internal */
type ChatActivityLaneViewProps = {
	lane: ChatActivityLane
	/** The place of the lane from the main rail, which sets how far a turn goes. */
	column: number
	/** The node of the event, which the lane of the event draws. */
	children: ReactNode
}

/**
 * Draws one lane of a row: the rail above the level of the node, the node or
 * the rail past it, and the rail below. A turn out of the main rail or into
 * it goes from the top of the row to the side of the node. Its style gives
 * it the column of the lane.
 *
 * @internal
 */
function ChatActivityLaneView({ lane, column, children }: ChatActivityLaneViewProps) {
	const slots = k()

	return (
		<span className={slots.lane}>
			{(lane.above === 'fork' || lane.above === 'merge') && (
				<span
					aria-hidden
					className={k({ above: lane.above }).turn}
					style={{ '--lane': column } as CSSProperties}
				/>
			)}
			<span aria-hidden className={k({ edge: 'above', shown: lane.above === 'rail' }).segment} />
			{lane.node ? (
				children
			) : (
				<span aria-hidden className={k({ edge: 'past', shown: lane.below }).segment} />
			)}
			<span aria-hidden className={k({ edge: 'below', shown: lane.below }).segment} />
		</span>
	)
}

/**
 * The mark in the node of an event. A step that ended shows its icon, and a
 * step that runs shows a pulse. An event with no status shows a small dot. Color alone
 * does not say a status, so the mark of a status carries the word as its name.
 *
 * @internal
 */
function ChatActivityNode({ status }: { status: ChatActivityEvent['status'] }) {
	const intl = useIntl()

	if (status === undefined) return <span aria-hidden className={k().point} />

	const label = intl.formatMessage(TOOL_STATUS[status].label)

	if (status === 'running') {
		return <StatusDot status="info" pulse label={label} className={k().pulse} />
	}

	return <Icon icon={END_ICON[status]} size={12} label={label} />
}

/** Draws one run of the sentence of an event. @internal */
function ChatActivityRunView({ run }: { run: ChatActivityRun }) {
	const intl = useIntl()

	const slots = k()

	if (typeof run === 'string') return run

	switch (run.kind) {
		case 'ref': {
			const name = (
				<span className={k({ code: run.icon !== 'pull-request' }).ref}>
					<Icon icon={REF_ICON[run.icon]} size={14} className={slots.refIcon} />
					<span className={slots.refLabel}>{run.label}</span>
				</span>
			)

			return run.href === undefined ? (
				name
			) : (
				<Link href={run.href} underline>
					{name}
				</Link>
			)
		}
		case 'diff':
			return (
				<span className={slots.diff}>
					<span aria-hidden>
						<span className={slots.added}>+{intl.formatNumber(run.added)}</span>{' '}
						<span className={slots.removed}>−{intl.formatNumber(run.removed)}</span>
					</span>
					<span className="sr-only">
						{intl.formatMessage(messages.diff, { added: run.added, removed: run.removed })}
					</span>
				</span>
			)
		case 'result':
			return <span className={k({ status: run.status }).result}>{run.label}</span>
	}
}
