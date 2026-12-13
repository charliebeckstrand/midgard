import type { ChatMessageData } from 'ui/modules/chat'
import { ChatCitationProvider, ChatTranscript, useChatSend } from 'ui/modules/chat'
import { transport } from './reply.ts'
import { targets } from './targets.tsx'

const initialMessages: ChatMessageData[] = [
	{ id: 'question', sender: 'user', content: 'How are late stops trending this week?' },
	{
		id: 'reply',
		sender: 'assistant',
		content: [{ kind: 'tool', id: 'step', label: 'Count late stops', status: 'failed' }],
		failed: true,
	},
]

export default function FailedReply() {
	const chat = useChatSend({ transport, initialMessages })

	// A Retry icon button starts the line of the failed reply. The old reply stays as a branch.
	return (
		<ChatCitationProvider targets={targets}>
			<ChatTranscript
				messages={chat.messages}
				streaming={chat.streaming}
				branches={chat.branches}
				onBranchChange={chat.showBranch}
				onRetry={chat.retry}
				className="h-72"
			/>
		</ChatCitationProvider>
	)
}
