/**
 * The rules over a chat transcript: transforms from one message list to the
 * next, and the readers that the shell runs before them. `useChatSend`
 * is the React shell above them: it holds the state, it mints the ids, and it
 * drives the transport.
 *
 * The shell holds the transcript as a tree ({@link ChatTree}), and a list rule
 * acts on its shown path. `retry` and `edit` add a branch through the
 * rules at the end, and keep the turns that they replace.
 *
 * No rule here reads a clock or a random source, because the caller supplies
 * each id: as an argument, or through the function `seedMessages` calls. That
 * is what makes the drop rule provable: a test can name the reply that one send
 * opened.
 */

import { addBranch } from './chat-branch/tree'
import type { ChatTree } from './chat-branch/types'
import { isEmptyContent } from './chat-content/normalize'
import type { ChatActionPart, ChatActionResult, ChatPart } from './chat-content/types'
import { applyChunk, failRunningTools } from './chat-stream'
import type { ChatMessageData, ChatReplyChunk, ChatRevision } from './types'

/** The index of the last user message, or `-1` when the transcript holds none. */
function findLastUserIndex(messages: ChatMessageData[]): number {
	return messages.findLastIndex((message) => message.sender === 'user')
}

/**
 * The transcript with the user's message at its end, under the id the caller
 * mints.
 *
 * @internal
 */
export function appendUserMessage(
	messages: ChatMessageData[],
	id: string,
	content: string | ChatPart[],
): ChatMessageData[] {
	return [...messages, { id, sender: 'user', content }]
}

/**
 * The transcript with an empty assistant bubble at its end. The bubble holds
 * the reply the transport is about to stream.
 *
 * @internal
 */
export function openReply(messages: ChatMessageData[], id: string): ChatMessageData[] {
	return [...messages, { id, sender: 'assistant', content: '' }]
}

/**
 * The transcript with one transport chunk folded in. A string or a part list
 * folds into the reply `id` names, and a {@link ChatRevision} folds into the
 * message that it names. An id that names no message changes nothing.
 *
 * The fold itself is [`applyChunk`](chat-stream.ts). A string is the full reply
 * so far and replaces the running text. A part list carries the blocks that
 * changed and merges by id. This rule only finds the message the chunk belongs
 * to; what a chunk means to the content it lands in belongs to one place.
 *
 * @internal
 */
export function applyReplyChunk(
	messages: ChatMessageData[],
	id: string,
	chunk: ChatReplyChunk,
): ChatMessageData[] {
	if (typeof chunk !== 'string' && !Array.isArray(chunk)) return reviseMessage(messages, chunk)

	return messages.map((message) =>
		message.id === id ? { ...message, content: applyChunk(message.content, chunk) } : message,
	)
}

/**
 * The transcript with a revision folded into the message that it names. The
 * parts merge by id, as a part-list chunk merges into a reply, and the message
 * takes `revised`.
 *
 * @internal
 */
export function reviseMessage(
	messages: ChatMessageData[],
	{ revise, parts }: ChatRevision,
): ChatMessageData[] {
	return messages.map((message) =>
		message.id === revise
			? {
					...message,
					content: applyChunk(message.content, parts),
					revised: true,
				}
			: message,
	)
}

/**
 * The open action that `partId` names in the message that `messageId` names,
 * or `undefined`. An action with a result is not open: an ask is answered once.
 *
 * @internal
 */
export function findOpenAction(
	messages: ChatMessageData[],
	messageId: string,
	partId: string,
): ChatActionPart | undefined {
	const content = messages.find((message) => message.id === messageId)?.content

	if (typeof content !== 'object') return undefined

	const part = content.find((candidate) => candidate.id === partId)

	return part?.kind === 'action' && part.result === undefined ? part : undefined
}

/**
 * The transcript with `result` on the open action that `partId` names. The
 * result merges into the message by part id, through the fold that a stream
 * takes. A part that is not an open action changes nothing.
 *
 * @internal
 */
export function resolveAction(
	messages: ChatMessageData[],
	messageId: string,
	partId: string,
	result: ChatActionResult,
): ChatMessageData[] {
	const part = findOpenAction(messages, messageId, partId)

	if (!part) return messages

	return applyReplyChunk(messages, messageId, [{ ...part, result }])
}

/**
 * The transcript without the reply `id` names, while that reply is still empty
 * and did not fail. A stop before the first chunk drops its own placeholder
 * this way, and keeps the user's message and any partial reply.
 *
 * @remarks
 * The rule reads the id rather than the empty content, so an empty bubble
 * another send opened stays. An id that opened no reply drops nothing.
 * A failed reply stays, empty or not, because it tells the reader that the
 * send failed ({@link failReply}).
 *
 * Empty is read from the content's structure, and never from its plain-text
 * projection. A reply that holds a block with no text of its own projects to an
 * empty string, and it is not an empty reply.
 *
 * @internal
 */
export function dropEmptyReply(messages: ChatMessageData[], id: string): ChatMessageData[] {
	const kept = messages.filter(
		(message) => !(message.id === id && !message.failed && isEmptyContent(message.content)),
	)

	// The settle runs on every exit of a send, so a list that drops nothing keeps
	// its identity.
	return kept.length === messages.length ? messages : kept
}

/**
 * The transcript with the reply `id` names marked `failed`. It keeps what the
 * reply already landed. A send that failed before its reply opened has no
 * reply yet, so the rule adds an empty assistant reply under `id` at the end.
 * The reader thus always sees that the send failed, and `retry` hides the
 * failed reply as a branch, as it hides any reply.
 *
 * @internal
 */
export function failReply(messages: ChatMessageData[], id: string): ChatMessageData[] {
	if (!messages.some((message) => message.id === id)) {
		return [...messages, { id, sender: 'assistant', content: '', failed: true }]
	}

	return messages.map((message) => (message.id === id ? { ...message, failed: true } : message))
}

/**
 * The transcript with every still-running step in the reply `id` names marked
 * failed. An id that names no message, and a reply holding no running step,
 * both change nothing. Both return the transcript by reference, so the settle
 * costs a re-render only where it settled something.
 *
 * This is what lets a `tool` block carry a `running` status at all. Without
 * it, a stopped or failed reply would strand a part as forever unfinished, and
 * draw a spinner that never stops. `useChatSend` runs this rule when a send
 * ends, for the reply and for each message that the stream revised. No step
 * therefore outlives the stream that opened it.
 *
 * The settle itself is [`failRunningTools`](chat-stream.ts), beside the fold a
 * chunk takes. This rule only finds the reply, as `applyReplyChunk` above it
 * only finds the reply. What an end-of-stream means to the content it lands in
 * belongs in one place, with the switch over part kinds that a later kind
 * extends.
 *
 * @internal
 */
export function failReplyTools(messages: ChatMessageData[], id: string): ChatMessageData[] {
	const reply = messages.find((message) => message.id === id)

	if (!reply) return messages

	const settled = failRunningTools(reply.content)

	if (settled === reply.content) return messages

	return messages.map((message) => (message.id === id ? { ...message, content: settled } : message))
}

/**
 * Whether a message names itself. An empty id is no id: a rule that matched on
 * `''` would name every message that carries none.
 *
 * `seedMessages`, `duplicateMessageIds`, and the row key of the transcript all
 * read this. The rule that assigns an id, the rule that reports a collision,
 * and the key therefore cannot disagree about what an id is.
 *
 * @internal
 */
export function hasMessageId(
	message: ChatMessageData,
): message is ChatMessageData & { id: string } {
	return Boolean(message.id)
}

/**
 * The transcript with an id on every message. One that carries an id keeps it,
 * and one that carries none takes the next id `mintId` returns.
 *
 * A seed message's id is the one a store persisted. Every target the transcript
 * holds is named by it. A fresh id would re-key the whole conversation at each
 * mount. A target written before a reload would name a message that no longer
 * exists.
 *
 * The caller mints, as it does for every rule here. It mints through a function
 * rather than an argument, because the rule cannot know how many ids it needs
 * until it reads the list. A test can still name every id it assigns.
 *
 * @internal
 * @param mintId - Returns the id for one message that carries none.
 */
export function seedMessages(messages: ChatMessageData[], mintId: () => string): ChatMessageData[] {
	return messages.map((message) => (hasMessageId(message) ? message : { ...message, id: mintId() }))
}

/**
 * The ids that more than one message carries, in the order a second message
 * claims each. An empty list means every message names itself.
 *
 * Every rule here reads an id rather than a position, so two messages under one
 * id are edited, branched, and rolled back together. The shell warns on this in
 * development. The rule is here because it is a fact about a transcript, and a
 * pure test can state it.
 *
 * @internal
 */
export function duplicateMessageIds(messages: ChatMessageData[]): string[] {
	const seen = new Set<string>()

	const duplicates = new Set<string>()

	for (const message of messages) {
		if (!hasMessageId(message)) continue

		if (seen.has(message.id)) duplicates.add(message.id)
		else seen.add(message.id)
	}

	return [...duplicates]
}

/**
 * The transcript with the reply to its last user message hidden as a branch,
 * with every turn after it. The place after that message then shows no branch,
 * and the reply that `retry` streams takes the newest branch there. A last
 * user message with no reply, and a transcript with no user message, both stay
 * as they are.
 *
 * @internal
 */
export function branchLastReply(tree: ChatTree): ChatTree {
	const index = findLastUserIndex(tree.path)

	return index === -1 ? tree : addBranch(tree, index + 1)
}

/**
 * The transcript with the reply `id` names hidden as a branch, with every turn
 * after it. `retry` runs it for a reply to an action, so the message that
 * holds the answered action stays. An id that names no message changes nothing.
 *
 * @internal
 */
export function branchReply(tree: ChatTree, id: string): ChatTree {
	const index = tree.path.findIndex((message) => message.id === id)

	return index === -1 ? tree : addBranch(tree, index)
}

/**
 * The user message `id` names, or `undefined` when the id names another message
 * or none. `edit` reads it as its guard, before it changes the transcript.
 *
 * @internal
 */
export function findUserMessage(
	messages: ChatMessageData[],
	id: string,
): ChatMessageData | undefined {
	return messages.find((message) => message.id === id && message.sender === 'user')
}

/**
 * The transcript with `content` as a new user message beside the message `id`
 * names, under the id `branchId` that the caller mints. The new message is
 * `edited`. It shows, and the reply that `edit` streams follows it. The old
 * message, its reply, and every turn after it hide as a branch. An id that
 * names no message changes nothing.
 *
 * @internal
 */
export function branchEditedMessage(
	tree: ChatTree,
	id: string,
	branchId: string,
	content: string | ChatPart[],
): ChatTree {
	const index = tree.path.findIndex((message) => message.id === id)

	return index === -1
		? tree
		: addBranch(tree, index, { id: branchId, sender: 'user', content, edited: true })
}
