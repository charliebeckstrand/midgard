'use client'

import {
	Check,
	ChevronDown,
	ChevronRight,
	File,
	GitBranch,
	GitCommitHorizontal,
	GitPullRequest,
	X,
} from 'lucide-react'
import type { CSSProperties, ComponentProps, ReactNode } from 'react'
import { useId, useMemo, useRef, useState } from 'react'
import { Button } from '../../components/button'
import { Collapse, CollapsePanel, CollapseTrigger } from '../../components/collapse'
import { Icon } from '../../components/icon'
import { Link } from '../../components/link'
import { Markdown } from '../../components/markdown'
import { StatusDot } from '../../components/status'
import { ariaAttr } from '../../core/aria-attr'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useMediaQuery } from '../../hooks/use-media-query'
import { ControlScope } from '../../primitives/control/context'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { useInScrollRegion } from '../../primitives/virtual/context'
import { WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { k } from '../../recipes/kata/chat-activity'
import { MESSAGE_HEADING_OFFSET } from './chat-constants'
import type {
	ChatActivityDecision,
	ChatActivityEvent,
	ChatActivityGroup,
	ChatActivityLane,
	ChatActivityRun,
} from './engine/chat-activity'
import {
	activityDiff,
	activityItemKeys,
	formatActivityDuration,
	toActivityGroups,
} from './engine/chat-activity'
import { TOOL_STATUS } from './engine/chat-tool-status'
import { useChatActivityFollow } from './use-chat-activity-follow'
import { useChatActivityNews } from './use-chat-activity-news'
import { useChatActivityWindow } from './use-chat-activity-window'
import { useChatAnswerFocus } from './use-chat-answer-focus'

const messages = defineMessages<{
	label: Record<never, never>
	count: { count: number }
	approved: Record<never, never>
	declined: Record<never, never>
	details: Record<never, never>
	approve: Record<never, never>
	decline: Record<never, never>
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
	approved: {
		id: 'ui.chat.activity.approved',
		defaultMessage: 'You approved',
		description: 'The record that the reader said yes to a request of an agent.',
	},
	approve: {
		id: 'ui.chat.activity.approve',
		defaultMessage: 'Approve',
		description: 'The button that says yes to a request of an agent in its log, such as a merge.',
	},
	decline: {
		id: 'ui.chat.activity.decline',
		defaultMessage: 'Decline',
		description: 'The button that says no to a request of an agent in its log, such as a merge.',
	},
	details: {
		id: 'ui.chat.activity.details',
		defaultMessage: 'Details',
		description:
			'The button that shows what lies behind a line of the log of an agent, such as the names of the tests that failed.',
	},
	declined: {
		id: 'ui.chat.activity.declined',
		defaultMessage: 'You declined',
		description: 'The record that the reader said no to a request of an agent.',
	},
})

/**
 * The text after the icon of a `ref`, which holds the icon to the name.
 *
 * WebKit breaks a line after an icon by the `white-space` of the next text.
 * Chromium and Firefox use the `white-space` of the nearest common ancestor.
 * Unicode forbids a break after a word joiner in each engine. The lead of the
 * ref is hidden, so the joiner is not in the name of a link. The lead cannot
 * be selected, so the joiner is not in a copy of the line.
 * @internal
 */
const WORD_JOINER = '\u2060'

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
	/**
	 * Fires when the reader answers a quote that waits for an answer
	 * (`decision: 'pending'`). Write the answer on the event as the `decision` of its
	 * quote, and the row records it. With no `onDecide`, the buttons of a
	 * pending quote are read-only, as an ask is where a message takes no answer.
	 */
	onDecide?: (eventId: string, decision: Exclude<ChatActivityDecision, 'pending'>) => void
	/**
	 * Whether the work goes on, so more events can come. While it does, the
	 * last phase is not finished and does not collapse, also between two of
	 * its steps.
	 *
	 * @defaultValue false
	 */
	running?: boolean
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
 * name of the log and the title. The name of a phase is a disclosure that
 * collapses the rows of its group when no step of it runs and no quote of it
 * waits. The name then shows where each rail goes. While the log is
 * `running`, its last phase does not collapse, because its next step can
 * still come.
 *
 * The log can be live: the owner gives it new events as the agent works.
 * Each step that ends, and each quote that starts to wait for the reader, is
 * spoken through the shared live region. The history that a log first gets,
 * at the mount or later, says nothing. In a scroll region, such as the
 * body of a sheet, the region follows the newest event while the reader is at
 * its end, as a transcript does. A scroll of the reader toward the start
 * stops it, and a scroll back to the end starts it again.
 *
 * A log of more than 100 events in a scroll region, such as the body of a
 * sheet, renders only the rows in view and the names of their phases. Each
 * row holds all of its rail, so the window draws the rail of each row that it
 * renders. A row keeps its position in its group for a screen reader. A print
 * renders each row.
 */
export function ChatActivity({
	events,
	title,
	onDecide,
	running = false,
	className,
	...props
}: ChatActivityProps) {
	const intl = useIntl()

	const id = useId()

	const slots = k()

	// The ids of the groups that the reader collapsed, and of the events whose
	// detail is open. The log holds them, and not a row, so the state of an
	// item that the window unmounts comes back with it.
	const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(() => new Set())

	const [openDetails, setOpenDetails] = useState<ReadonlySet<string>>(() => new Set())

	const groups = useMemo(
		() => toActivityGroups(events, collapsed, running),
		[events, collapsed, running],
	)

	// A collapsed group that runs again, or whose quote waits, draws open and
	// leaves the set. It thus stays open when it ends again, and only the reader
	// shuts a group. The update runs in the render, as React adjusts a state to
	// new props, so no commit draws the group shut.
	const reopened = groups.filter((group) => !group.finished && collapsed.has(group.id))

	if (reopened.length > 0) {
		setCollapsed(reopened.reduce((set, group) => withMember(set, group.id, false), collapsed))
	}

	const keys = useMemo(() => activityItemKeys(groups), [groups])

	const logRef = useRef<HTMLDivElement>(null)

	const inScrollRegion = useInScrollRegion()

	const printing = useMediaQuery('print')

	// A long log in a scroll region renders the items in view. A print renders
	// each item.
	const whole = events.length <= WINDOW_ABOVE || printing

	const view = useChatActivityWindow({ enabled: inScrollRegion, whole, keys, logRef })

	useChatActivityFollow({ enabled: inScrollRegion, events, logRef })

	useChatActivityNews(events)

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
			<div
				ref={logRef}
				className={k({ region: inScrollRegion }).log}
				style={
					inScrollRegion
						? { paddingTop: view.paddingTop, paddingBottom: view.paddingBottom }
						: undefined
				}
			>
				{groups.map((group) => {
					const named = group.phase !== undefined

					// The index of the first row of the group in the items of the log.
					const rowStart = group.start + (named ? 1 : 0)

					const end = rowStart + (group.collapsed ? 0 : group.rows.length)

					// A group renders while one of its items renders.
					if (!view.reaches(group.start, end)) return null

					return (
						<div key={group.id}>
							{named && view.shown(group.start) && (
								<ChatActivityPhase
									ref={view.measureRef}
									group={group}
									index={inScrollRegion ? group.start : undefined}
									style={view.itemStyle(group.start)}
									onCollapsedChange={(shut) =>
										setCollapsed((prev) => withMember(prev, group.id, shut))
									}
								/>
							)}
							{!group.collapsed && (
								<ol aria-label={group.phase} className={slots.list}>
									{group.rows.map(
										({ event, lanes }, at) =>
											view.shown(rowStart + at) && (
												<ChatActivityItem
													key={event.id}
													ref={view.measureRef}
													event={event}
													lanes={lanes}
													detailOpen={openDetails.has(event.id)}
													onDetailOpenChange={(open) =>
														setOpenDetails((prev) => withMember(prev, event.id, open))
													}
													onDecide={onDecide}
													style={view.itemStyle(rowStart + at)}
													windowRow={
														inScrollRegion
															? {
																	index: rowStart + at,
																	posInSet: at + 1,
																	setSize: group.rows.length,
																}
															: undefined
													}
												/>
											),
									)}
								</ol>
							)}
						</div>
					)
				})}
			</div>
		</section>
	)
}

/** Props for {@link ChatActivityPhase}. @internal */
type ChatActivityPhaseProps = {
	/** The measure ref of the window, in a scroll region. */
	ref?: ((node: Element | null) => void) | undefined
	group: ChatActivityGroup
	/** The index of the name in the items of the log, in a scroll region. */
	index: number | undefined
	style: CSSProperties | undefined
	onCollapsedChange: (collapsed: boolean) => void
}

/**
 * The name of the phase of a group: the rail of each lane, and a disclosure
 * button that collapses the rows of the group. Its label is the name and the
 * count of the rows, as the group row of `Grid`.
 *
 * @remarks
 * A group collapses when it is finished. While a step of it runs, the name
 * stays a button, so it keeps the focus that it has, but it is
 * `aria-disabled`, leaves the tab order, shows no chevron, and does nothing.
 *
 * @internal
 */
function ChatActivityPhase({
	ref,
	group,
	index,
	style,
	onCollapsedChange,
}: ChatActivityPhaseProps) {
	const intl = useIntl()

	const slots = k()

	const { finished, collapsed } = group

	return (
		<div
			ref={ref}
			data-index={index}
			style={style}
			data-slot="chat-activity-phase"
			className={slots.phase}
		>
			<span aria-hidden className={slots.marker}>
				{group.name.map((lane, column) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: a lane is its column, and has no other id.
					<ChatActivityNameLane key={column} lane={lane} column={column} />
				))}
			</span>
			<span className={slots.phaseName}>
				<button
					type="button"
					aria-expanded={!collapsed}
					aria-disabled={ariaAttr(!finished)}
					data-open={dataAttr(!collapsed)}
					data-disabled={dataAttr(!finished)}
					tabIndex={finished ? undefined : -1}
					onClick={() => {
						if (finished) onCollapsedChange(!collapsed)
					}}
					className={slots.phaseToggle}
				>
					{group.phase} ({intl.formatNumber(group.rows.length)})
					{finished && <Icon icon={collapsed ? ChevronRight : ChevronDown} size={12} />}
				</button>
			</span>
		</div>
	)
}

/** Props for {@link ChatActivityItem}. @internal */
type ChatActivityItemProps = {
	/** The measure ref of the window, in a scroll region. */
	ref?: ((node: Element | null) => void) | undefined
	event: ChatActivityEvent
	/** What each lane draws beside the event. */
	lanes: ChatActivityLane[]
	/** Whether the detail of the event is open. The log holds it. */
	detailOpen: boolean
	onDetailOpenChange: (open: boolean) => void
	onDecide: ChatActivityProps['onDecide']
	/** The room above a row that the window keeps out of view (`gaps`). */
	style?: CSSProperties | undefined
	/**
	 * The place of the row in a scroll region, where the log can window its
	 * items: its index in the items of the log, and its position in its group.
	 * A screen reader thus reads "n of m" when the window does not render each
	 * row of the group.
	 */
	windowRow?: { index: number; posInSet: number; setSize: number } | undefined
}

/** The icon of the node of an event that ended. @internal */
const END_ICON = { done: Check, failed: X } as const

/**
 * One row of a {@link ChatActivity}: the node on the rail, the line, the
 * detail, the quote, the time, and the duration.
 *
 * @remarks
 * A row with a `detail` is a disclosure over {@link Collapse}, closed to
 * start, with a lazy panel, as a tool step is. The line can hold a link, so
 * the line is not the trigger: a small button at its end is. The panel is
 * under the line, above the quote.
 *
 * A row with no detail is the same `Collapse`, with no trigger and no panel.
 * A detail that comes later thus keeps the line and the quote mounted, and
 * the focus in them.
 *
 * @internal
 */
function ChatActivityItem({
	ref,
	event,
	lanes,
	detailOpen,
	onDetailOpenChange,
	onDecide,
	style,
	windowRow,
}: ChatActivityItemProps) {
	const intl = useIntl()

	const slots = k()

	const runs = typeof event.text === 'string' ? [event.text] : event.text

	const line = (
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
			{event.detail !== undefined && (
				<>
					{' '}
					<CollapseTrigger className={slots.detailTrigger}>
						{intl.formatMessage(messages.details)}
						<Icon icon={ChevronDown} size={14} className={slots.detailChevron} />
					</CollapseTrigger>
				</>
			)}
		</p>
	)

	const quote = event.quote !== undefined && (
		<ChatActivityQuote
			quote={event.quote}
			onDecide={onDecide && ((decision) => onDecide(event.id, decision))}
		/>
	)

	return (
		<li
			ref={ref}
			data-index={windowRow?.index}
			aria-posinset={windowRow?.posInSet}
			aria-setsize={windowRow?.setSize}
			style={style}
			data-slot="chat-activity-item"
			data-status={event.status}
			className={slots.item}
		>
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
			<Collapse
				open={detailOpen}
				onOpenChange={onDetailOpenChange}
				mount="lazy"
				className={slots.body}
			>
				{line}
				{event.detail !== undefined && (
					<CollapsePanel>
						<div data-slot="chat-activity-detail" className={slots.detail}>
							<Markdown headingOffset={MESSAGE_HEADING_OFFSET}>{event.detail}</Markdown>
						</div>
					</CollapsePanel>
				)}
				{quote}
			</Collapse>
			{(event.timestamp !== undefined || event.duration !== undefined) && (
				<span className={slots.timestamp}>
					{event.timestamp}
					{event.duration !== undefined && (
						<span className={slots.duration}>
							<span aria-hidden>{formatActivityDuration(intl, event.duration, 'narrow')}</span>
							<span className="sr-only">
								{formatActivityDuration(intl, event.duration, 'long')}
							</span>
						</span>
					)}
				</span>
			)}
		</li>
	)
}

/** Props for {@link ChatActivityQuote}. @internal */
type ChatActivityQuoteProps = {
	quote: NonNullable<ChatActivityEvent['quote']>
	onDecide: ((decision: Exclude<ChatActivityDecision, 'pending'>) => void) | undefined
}

/**
 * The quote of an event, and the answer of the reader to it: Approve and
 * Decline while the agent waits, then the record of the answer.
 *
 * @remarks
 * The owner writes the answer on the event, so the record replaces the
 * buttons in a later render. The record takes the focus from a button, as
 * the alert of an answered ask takes it in a message
 * ({@link useChatAnswerFocus}). A quote that stops its ask with no answer has
 * no record, so the quote takes the focus. With no `onDecide`, the buttons
 * draw in a locked scope, read-only.
 *
 * @internal
 */
function ChatActivityQuote({ quote: { text, decision }, onDecide }: ChatActivityQuoteProps) {
	const intl = useIntl()

	const slots = k()

	const { askRef, answered, answerRef } = useChatAnswerFocus()

	const answer = (next: Exclude<ChatActivityDecision, 'pending'>) => {
		answered()

		onDecide?.(next)
	}

	const plain = decision === undefined

	return (
		<>
			<div
				ref={plain ? answerRef : undefined}
				tabIndex={plain ? -1 : undefined}
				data-slot="chat-activity-quote"
				className={slots.quote}
			>
				<Markdown headingOffset={MESSAGE_HEADING_OFFSET}>{text}</Markdown>
			</div>
			{decision === 'pending' && (
				<ControlScope locked={onDecide === undefined}>
					<div ref={askRef} data-slot="chat-activity-ask" className={slots.ask}>
						<Button size="sm" onClick={() => answer('approved')}>
							{intl.formatMessage(messages.approve)}
						</Button>
						<Button size="sm" variant="plain" onClick={() => answer('declined')}>
							{intl.formatMessage(messages.decline)}
						</Button>
					</div>
				</ControlScope>
			)}
			{decision !== undefined && decision !== 'pending' && (
				<p ref={answerRef} tabIndex={-1} className={slots.decision}>
					<Icon icon={decision === 'approved' ? Check : X} size={14} />
					{intl.formatMessage(messages[decision])}
				</p>
			)}
		</>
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
 * Draws one lane beside the name of a phase: the rail above the middle of
 * the line of the name and the rail below it. A turn out of the main rail or
 * into it goes from the top of the name to the middle of its line. Its style
 * gives it the column of the lane.
 *
 * @internal
 */
function ChatActivityNameLane({ lane, column }: { lane: ChatActivityLane; column: number }) {
	const slots = k()

	return (
		<span className={slots.lane}>
			{(lane.above === 'fork' || lane.above === 'merge') && (
				<span
					className={k({ above: lane.above }).nameTurn}
					style={{ '--lane': column } as CSSProperties}
				/>
			)}
			<span className={k({ edge: 'name', shown: lane.above === 'rail' }).segment} />
			<span className={k({ edge: 'through', shown: lane.below }).segment} />
		</span>
	)
}

/**
 * The set `set` with `id` in it when `member` is true, and out of it when
 * not. It is `set` itself when that is already so, so a state that holds it
 * does not render again.
 */
function withMember(set: ReadonlySet<string>, id: string, member: boolean): ReadonlySet<string> {
	if (set.has(id) === member) return set

	const next = new Set(set)

	if (member) next.add(id)
	else next.delete(id)

	return next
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
					<span aria-hidden className={slots.refLead}>
						<Icon icon={REF_ICON[run.icon]} size={14} className={slots.refIcon} />
						{WORD_JOINER}
					</span>
					<span>{run.label}</span>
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
						{intl.formatMessage(activityDiff, { added: run.added, removed: run.removed })}
					</span>
				</span>
			)
		case 'result':
			return <span className={k({ status: run.status }).result}>{run.label}</span>
	}
}
