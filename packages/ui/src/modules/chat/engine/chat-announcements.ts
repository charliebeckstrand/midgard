/**
 * Pure builders for the polite a11y announcements of the chat (WCAG 4.1.3):
 * the status string that {@link ChatTranscript} narrates through the shared
 * live region when it changes, and the news of a `ChatActivity`. Kept pure and
 * separate from the components so the wording is unit-testable without
 * rendering, as the grid's already is.
 *
 * The rule of the transcript: say that a reply started, and say the reply
 * once it has settled. Never say a chunk. A reply rewrites itself many times
 * a second, and a region that read every rewrite would be worse than silence.
 * The rule of an activity log is the same: say each step that ended, and not
 * each step that starts. Also say each quote that starts to wait for the
 * reader, because the agent stops until the reader answers (`activityNews`).
 *
 * Each builder takes the intl of the reader and speaks in its language.
 */

import { defineMessage, defineMessages } from '../../../primitives/intl/intl-messages'
import type { IntlShape } from '../../../primitives/intl/types'
import type { ChatActivityEvent, ChatActivityRun } from './chat-activity'
import { activityAsks, activityDiff } from './chat-activity'
import { toChatParts } from './chat-content/normalize'
import { BLOCK_SEPARATOR, chatContentText } from './chat-content/text'
import type { ChatPart } from './chat-content/types'
import { TOOL_STATUS } from './chat-tool-status'
import type { ChatMessageData } from './types'

const replyMessages = defineMessages<{
	replying: Record<never, never>
	views: { views: number }
}>({
	// One string for the whole wait, because the status is the same at every
	// chunk and the announcer speaks only on a change.
	replying: {
		id: 'ui.chat.replying',
		defaultMessage: 'Assistant is replying',
		description: 'Spoken while a reply of the assistant arrives in a chat.',
	},
	views: {
		id: 'ui.chat.views',
		defaultMessage: '{views, plural, one {# embedded view} other {# embedded views}}',
		description:
			'Spoken after a reply of the assistant that holds views, such as charts. The count is the number of views.',
	},
})

/**
 * The line of a failed reply: shown at the end of its bubble, and spoken after
 * its prose.
 *
 * @internal
 */
export const replyFailed = defineMessage({
	id: 'ui.chat.replyFailed',
	defaultMessage: 'The reply failed.',
	description:
		'Shown and spoken at the end of a reply of the assistant when the reply could not be completed.',
})

/**
 * How many blocks in the content draw through the embed registry.
 *
 * @internal
 */
function embedCount(content: string | ChatPart[]): number {
	return toChatParts(content).filter((part) => part.kind === 'embed').length
}

/**
 * The announcement for one settled reply: its prose, and a count of the views
 * it carries.
 *
 * The views are counted, never named. An embed's `name` addresses a renderer
 * (`stops-trend`) and speaking it would read a developer's key to a reader who
 * cannot act on it. The count says a block is there and that the prose is not
 * the whole reply.
 *
 * The view's own content is not read here either, and that is the design rather
 * than a gap. A chart in the package ships its own hidden data table, so the
 * readout belongs to the embed. The transcript states only that one arrived.
 *
 * @internal
 */
export function describeReply(intl: IntlShape, content: string | ChatPart[]): string {
	const spoken = chatContentText(content)

	const views = embedCount(content)

	if (views === 0) return spoken

	const summary = intl.formatMessage(replyMessages.views, { views })

	return spoken ? `${spoken}${BLOCK_SEPARATOR}${summary}` : summary
}

/**
 * What a reader is told about the transcript as it stands: that a reply is
 * arriving, or the last settled reply. A failed reply ends with the line that
 * says so.
 *
 * A transcript whose last message is the reader's own says nothing. The reader
 * wrote it, so it is not news, and the reply to it has not started yet.
 *
 * @internal
 * @param intl - The intl of the reader.
 * @param messages - The transcript, oldest first.
 * @param streaming - Whether a reply is in flight. Absent reads as settled, so
 * the rule takes the transcript's own optional prop without a cast.
 */
export function describeTranscript(
	intl: IntlShape,
	messages: ChatMessageData[],
	streaming = false,
): string {
	if (streaming) return intl.formatMessage(replyMessages.replying)

	const last = messages.at(-1)

	if (last?.sender !== 'assistant') return ''

	const reply = describeReply(intl, last.content)

	if (!last.failed) return reply

	const failure = intl.formatMessage(replyFailed)

	return reply ? `${reply}${BLOCK_SEPARATOR}${failure}` : failure
}

/** The words of one run of the line of an activity event. @internal */
function runText(intl: IntlShape, run: ChatActivityRun): string {
	if (typeof run === 'string') return run

	switch (run.kind) {
		case 'ref':
		case 'result':
			return run.label
		case 'diff':
			return intl.formatMessage(activityDiff, { added: run.added, removed: run.removed })
	}
}

/**
 * The announcement for the events of an activity log that a reader needs to
 * hear about (`activityNews`): for each, the line as it reads, the word of its
 * status, and the quote that waits for the answer of the reader.
 *
 * @internal
 */
export function describeActivity(intl: IntlShape, events: readonly ChatActivityEvent[]): string {
	return events
		.map((event) => {
			const runs = typeof event.text === 'string' ? [event.text] : event.text

			const line = [event.actor, runs.map((run) => runText(intl, run)).join('')]
				.filter((part) => part !== undefined)
				.join(' ')

			const status =
				event.status === undefined ? [] : [intl.formatMessage(TOOL_STATUS[event.status].label)]

			const ask = event.quote !== undefined && activityAsks(event) ? [event.quote.text] : []

			return [line, ...status, ...ask].join(BLOCK_SEPARATOR)
		})
		.join(BLOCK_SEPARATOR)
}
