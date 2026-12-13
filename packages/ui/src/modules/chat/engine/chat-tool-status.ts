import type { StatusDotProps } from '../../../components/status'
import { defineMessages } from '../../../primitives/intl/intl-messages'
import type { MessageDescriptor } from '../../../primitives/intl/types'
import type { ChatToolStatus } from './chat-content/types'

/** How one status draws and what it is called. @internal */
type StatusLook = {
	status: StatusDotProps['status']
	label: MessageDescriptor
	pulse: boolean
}

const messages = defineMessages({
	running: {
		id: 'ui.chat.running',
		defaultMessage: 'Running',
		description: 'The status of a step of the assistant that has not ended.',
	},
	done: {
		id: 'ui.chat.done',
		defaultMessage: 'Done',
		description: 'The status of a step of the assistant that ended well.',
	},
	failed: {
		id: 'ui.chat.failed',
		defaultMessage: 'Failed',
		description: 'The status of a step of the assistant that ended with an error.',
	},
})

/**
 * The look and the word for each status of a step. Color alone conveys a
 * status, so the dot carries the word as its accessible name. A mute dot
 * beside a name that does not say how the step ended fails WCAG 1.4.1.
 *
 * @internal
 */
export const TOOL_STATUS = {
	running: { status: 'info', label: messages.running, pulse: true },
	done: { status: 'active', label: messages.done, pulse: false },
	failed: { status: 'error', label: messages.failed, pulse: false },
} as const satisfies Record<ChatToolStatus, StatusLook>
