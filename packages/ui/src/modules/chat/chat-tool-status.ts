import type { StatusDotProps } from '../../components/status'
import type { Color } from '../../core/recipe/colors'
import { defineMessages } from '../../primitives/intl/intl-messages'
import type { MessageDescriptor } from '../../primitives/intl/types'
import type { ChatToolStatus } from './engine/chat-content/types'

/** How one status draws and what it is called. @internal */
type StatusLook = {
	status: StatusDotProps['status']
	color: Color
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
 * The look and the word for each status of a step: the hue of its dot, the
 * hue of its badge, and its name. Color alone conveys a status, so a dot
 * carries the word as its accessible name. A mute dot beside a name that does
 * not say how the step ended fails WCAG 1.4.1.
 *
 * @internal
 */
export const TOOL_STATUS = {
	running: { status: 'info', color: 'blue', label: messages.running, pulse: true },
	done: { status: 'active', color: 'green', label: messages.done, pulse: false },
	failed: { status: 'error', color: 'red', label: messages.failed, pulse: false },
} as const satisfies Record<ChatToolStatus, StatusLook>
