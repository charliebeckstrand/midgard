'use client'

import { Collapse, CollapsePanel, CollapseTrigger } from '../../components/collapse'
import { Markdown } from '../../components/markdown'
import { StatusDot } from '../../components/status'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { k } from '../../recipes/kata/chat-message'
import { MESSAGE_HEADING_OFFSET } from './chat-constants'
import type { ChatToolPart } from './engine/chat-content/types'
import { TOOL_STATUS } from './engine/chat-tool-status'

/** Props for {@link ChatTool}. @internal */
export type ChatToolProps = {
	/** The step to draw. */
	part: ChatToolPart
	className?: string
}

/**
 * Draws one `tool` block: a step the assistant took, as a line naming what ran
 * and how it ended, over the detail it opens to.
 *
 * @remarks
 * A step with `detail` is a disclosure over {@link Collapse}, closed to start. A
 * reader wants the answer first, and the working only when they doubt it. The
 * panel mounts lazily and is then held. A step nobody opens therefore costs no
 * Markdown lex, and one closed after opening keeps what it drew.
 *
 * A closed step fits its head, and not the width of the bubble. An open step
 * fills the bubble, so its detail has room. The detail adds nothing to the
 * width of the bubble, so the prose around the step does not reflow.
 *
 * A step with no detail draws as a plain line. There is nothing behind it, and
 * a disclosure that opens onto nothing is a control lying about having
 * something to show.
 *
 * The step takes no color of its own beyond the status dot's. It sits in a
 * bubble whose fill differs by speaker. A muted foreground that clears AA
 * against the page does not clear it against the fill of the assistant. The
 * rule of the step rides `currentColor` instead, so it holds on every bubble.
 *
 * @internal
 */
export function ChatTool({ part, className }: ChatToolProps) {
	const intl = useIntl()

	const { status, label, pulse } = TOOL_STATUS[part.status]

	const slots = k().tool

	// How it ended, what ran, and the line saying what it did: the same content
	// whether it heads a plain line or a disclosure trigger.
	const head = (
		<>
			<StatusDot size="sm" status={status} pulse={pulse} label={intl.formatMessage(label)} />
			<span data-slot="chat-tool-label" className={slots.label}>
				{part.label}
			</span>
			{part.summary !== undefined && (
				<span data-slot="chat-tool-summary" className={slots.summary}>
					{part.summary}
				</span>
			)}
		</>
	)

	return (
		<div data-slot="chat-tool" data-status={part.status} className={cn(slots.base, className)}>
			{part.detail === undefined ? (
				<div className={slots.head}>{head}</div>
			) : (
				<Collapse mount="lazy">
					<CollapseTrigger className={cn(slots.head, slots.trigger)}>{head}</CollapseTrigger>
					<CollapsePanel>
						<div data-slot="chat-tool-detail" className={slots.details}>
							<Markdown headingOffset={MESSAGE_HEADING_OFFSET}>{part.detail}</Markdown>
						</div>
					</CollapsePanel>
				</Collapse>
			)}
		</div>
	)
}
