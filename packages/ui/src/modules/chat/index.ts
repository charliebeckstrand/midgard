/**
 * The parts of a chat: a transcript, message bubbles, a prompt, a list of
 * conversations, and a log of what an agent did.
 *
 * @packageDocumentation
 */

export type { ChatMessageVariants } from '../../recipes/kata/chat-message'
export { ChatActivity, type ChatActivityProps } from './chat-activity'
export {
	ChatCitationProvider,
	type ChatCitationProviderProps,
} from './chat-citation-provider'
export { ChatEmbedProvider, type ChatEmbedProviderProps } from './chat-embed-provider'
export { ChatList, type ChatListProps } from './chat-list'
export { ChatListItem, type ChatListItemProps } from './chat-list-item'
export {
	ChatMessage,
	type ChatMessageContextMenuOptions,
	type ChatMessageProps,
} from './chat-message'
export {
	ChatPrompt,
	type ChatPromptAttachmentsOptions,
	type ChatPromptProps,
	type ChatPromptWysiwygOptions,
} from './chat-prompt'
export { ChatTranscript, type ChatTranscriptProps } from './chat-transcript'
export {
	ChatTranscriptSkeleton,
	type ChatTranscriptSkeletonProps,
} from './chat-transcript-skeleton'
export { chatActionParameters } from './engine/chat-action-parameters'
export type {
	ChatActivityDecision,
	ChatActivityEvent,
	ChatActivityRun,
} from './engine/chat-activity'
export {
	AG_UI_ACTIVITY_START,
	type ChatAgUiActivity,
	type ChatAgUiActivityOptions,
	type ChatAgUiActivitySubject,
	type ChatAgUiCall,
	type ChatAgUiResume,
	decideAgUiActivity,
	readAgUiActivity,
	toAgUiResume,
} from './engine/chat-activity-ag-ui'
export {
	type ChatAgUiEvent,
	type ChatAgUiOptions,
	type ChatAgUiToolMessage,
	fromAgUiEvents,
	toAgUiToolMessage,
} from './engine/chat-ag-ui'
export type { ChatBranch } from './engine/chat-branch/types'
export {
	type ChatStopSelection,
	toCategorySelection,
	toRegionSelection,
	toStopSelection,
} from './engine/chat-citation'
export { chatContentText } from './engine/chat-content/text'
export type {
	ChatActionField,
	ChatActionInput,
	ChatActionOption,
	ChatActionPart,
	ChatActionResult,
	ChatCitation,
	ChatEmbedPart,
	ChatPart,
	ChatTextPart,
	ChatToolPart,
	ChatToolStatus,
} from './engine/chat-content/types'
export type { ChatMessageData, ChatReplyChunk, ChatRevision } from './engine/types'
export type {
	ChatCitationTarget,
	ChatCitationTargets,
	ChatEmbedRegistry,
	ChatEmbedRenderer,
	ChatPromptItem,
	ChatPromptSource,
} from './types'
export type {
	ChatCitationTrigger,
	ChatCitationTriggerInput,
} from './use-chat-citation-trigger'
export { type ChatDraft, type ChatDraftOptions, useChatDraft } from './use-chat-draft'
export {
	type ChatSend,
	type ChatSendOptions,
	type ChatTransport,
	type ChatTransportMessage,
	useChatSend,
} from './use-chat-send'
