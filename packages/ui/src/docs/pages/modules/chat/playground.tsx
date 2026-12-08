import type { ChatMessageProps } from 'ui/modules/chat'
import { ChatMessage } from 'ui/modules/chat'

export default function ChatPlayground(props: ChatMessageProps) {
	return <ChatMessage {...props}>Heading out now. ETA 3:00 PM.</ChatMessage>
}
