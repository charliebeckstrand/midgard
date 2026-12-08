'use client'

import type { Dispatch, SetStateAction } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useStableValue } from '../../hooks/use-stable-value'
import { noop } from '../../utilities/noop'
import { randomId } from '../../utilities/random-id'
import {
	chatBranches,
	sameBranches,
	showBranch as showChatBranch,
	showNewestBranch,
	toChatTree,
	withPath,
} from './engine/chat-branch/tree'
import type { ChatBranch } from './engine/chat-branch/types'
import { toChatParts } from './engine/chat-content/normalize'
import { chatPartsText } from './engine/chat-content/text'
import type {
	ChatActionPart,
	ChatActionResult,
	ChatCitation,
	ChatPart,
} from './engine/chat-content/types'
import { draftCitations, draftContent, userContent } from './engine/chat-draft/content'
import {
	appendUserMessage,
	applyReplyChunk,
	branchEditedMessage,
	branchLastReply,
	dropEmptyReply,
	duplicateMessageIds,
	failReply,
	failReplyTools,
	findLastUserMessage,
	findOpenAction,
	findUserMessage,
	openReply,
	resolveAction,
	seedMessages,
} from './engine/chat-transcript'
import type { ChatMessageData, ChatReplyChunk } from './engine/types'

/**
 * Fails loud in dev (once per mount) when two seed messages share an id.
 *
 * The hook cannot repair this. Minting a fresh id for the second message would
 * discard the id a store persisted. That is the defect the seeding rule exists
 * to avoid. The guard reports and leaves the transcript as the caller built it.
 *
 * Read once, because the seed is read once. A later `initialMessages` does not
 * reach the state, so a later scan would report a list the hook never held. It
 * also keeps the scan off the streaming path, where it would run per chunk.
 *
 * @internal
 */
function useDuplicateSeedIdWarning(seed: ChatMessageData[] | undefined): void {
	const warned = useRef(false)

	useEffect(() => {
		if (process.env.NODE_ENV === 'production' || warned.current) return

		warned.current = true

		const duplicates = duplicateMessageIds(seed ?? [])

		if (duplicates.length === 0) return

		console.warn(
			`useChatSend({ initialMessages }): ${duplicates.map((id) => `"${id}"`).join(', ')} names more than one message. Every rule over the transcript reads an id rather than a position, so messages under one id are edited, branched, and rolled back together. Give each message its own id.`,
		)
	}, [seed])
}

/**
 * Produces an assistant reply for a sent message as a stream of chunks.
 *
 * @remarks
 * A chunk is a string or a list of {@link ChatPart}s, and the two mean
 * different things. Each yielded *string* is the full reply's prose so far (not
 * a delta), so it replaces the bubble's running text rather than extends it.
 * This mirrors SSE transports that emit the running text. A transport that
 * yields only strings never gives the reply a part list.
 *
 * Each yielded *part list* carries the blocks that changed, and it merges into
 * the reply by part id. A chart yielded after two paragraphs therefore joins
 * them and does not replace them. A later string chunk keeps writing the prose
 * without touching the chart. Yield once for a non-streaming reply.
 *
 * Name every part. A merge reads a part's id and never its position, because an
 * insertion moves every position after it. A part yielded under an id the reply
 * already holds replaces that block whole. That is how a tool call that turns
 * from running to done reports itself.
 *
 * Each yielded `ChatRevision` merges its parts into the earlier message
 * that it names, by the same rule, and the message takes `revised`. That is
 * how the agent keeps no stale text in
 * a message after the reader acts, such as a sentence that asks for details
 * that the reader just gave. A stream that yields only revisions opens no
 * bubble of its own, because an empty reply goes when the stream ends.
 *
 * Throwing (or rejecting) marks the reply `failed` and triggers
 * {@link ChatSendOptions.onError}. The reply keeps what it already landed. A
 * reply that had not opened yet is added empty, so the transcript says that the
 * send failed.
 *
 * `signal` aborts when {@link ChatSend.stop} is called. Forward it to the
 * underlying request (e.g. `fetch(url, { signal })`), so the transport stops
 * producing, not just the hook consuming. A transport that ignores it still
 * has its chunks dropped, but keeps running underneath.
 *
 * `message` holds the user message as parts. A transport that reads only
 * `content` gets the same text, because `content` is the plain-text
 * projection of those parts. A transport that reads `message` also gets the
 * citations of the text, such as a dataset that the reader chose to scope the
 * question. A citation is constructed and not parsed, so the text of a reader
 * cannot hold one. The client builds the message, so the server must still
 * authorize each `selector` that it gets.
 *
 * @param content - The trimmed user message being sent, as plain text. An
 * action submit sends no message, so its content is empty.
 * @param signal - Aborts when the send is stopped.
 * @param message - The user message being sent, as parts, or the action that
 * the reader submitted. See {@link ChatTransportMessage}.
 * @returns An async iterable of reply chunks.
 */
export type ChatTransport = (
	content: string,
	signal: AbortSignal,
	message: ChatTransportMessage,
) => AsyncIterable<ChatReplyChunk> | Promise<AsyncIterable<ChatReplyChunk>>

/** What a {@link ChatTransport} streams a reply to: a user message, or an action submit. */
export type ChatTransportMessage = {
	/**
	 * The parts of the message. A send of text alone gives one text part. A
	 * send with citations gives one text part with those citations on it. An
	 * action submit gives none.
	 */
	parts: ChatPart[]
	/**
	 * The action that the reader submitted, with its `result`, and the id of
	 * the message that holds it. Present only for {@link ChatSend.submitAction}.
	 * The reply can revise that message through a {@link ChatRevision}. Under
	 * AG-UI, the `id` of the part is the id of the tool call, and
	 * `toAgUiToolMessage` gives `result` to the next run as the tool message.
	 */
	action?: { messageId: string; part: ChatActionPart & { result: ChatActionResult } }
}

/** Options for {@link useChatSend}. */
export type ChatSendOptions = {
	/**
	 * Seed messages. A message that carries an id keeps it, and a message that
	 * carries none is assigned a client id.
	 *
	 * @remarks
	 * The id a seed message carries is the one a store persisted, so the hook
	 * keeps it. Every target the transcript holds is named by it. That covers a
	 * React key, an {@link ChatSend.edit} call, and (once a message holds parts)
	 * the message half of a part's address. A hook that minted a fresh id here
	 * would re-key the whole conversation at each mount. A target written before a
	 * reload would name a message that no longer exists.
	 *
	 * An id must be unique in the transcript, because every rule over the
	 * transcript reads it. Two messages under one id are edited, branched, and
	 * rolled back together, so a duplicate warns once in development.
	 */
	initialMessages?: ChatMessageData[]
	/** Streams the assistant reply for a sent message. See {@link ChatTransport}. */
	transport: ChatTransport
	/**
	 * Fires when a send completes without error, with the trimmed content.
	 *
	 * @remarks
	 * This reports the completed send, not the submit gesture. The gesture is
	 * `useChatDraft`'s `onSubmit`, which fires when the composer submits; this
	 * fires after the transport's last chunk lands. A stop or a transport
	 * failure skips it. A {@link ChatSend.submitAction} sends no message of the
	 * reader, so its reply skips it too.
	 */
	onSent?: (content: string) => void
	/** Fires when the transport throws or the stream fails, after the reply is marked `failed`. */
	onError?: (error: unknown) => void
}

/** Return shape of {@link useChatSend}. */
export type ChatSend = {
	/**
	 * The live message list (optimistic user message + streamed assistant
	 * reply). It is the shown path through the branches of the transcript.
	 */
	messages: ChatMessageData[]
	/**
	 * The branches on the shown path, by the id of the message that shows. A
	 * message with one branch has no entry. Give it to the `branches` of
	 * {@link ChatTranscript}.
	 *
	 * @remarks
	 * The object keeps its identity while the branches stay the same, so a
	 * streamed chunk does not change it.
	 */
	branches: Readonly<Record<string, ChatBranch>>
	/** True while a reply is in flight. */
	streaming: boolean
	/**
	 * Optimistically appends the user message and streams the reply via the
	 * transport. No-ops on empty input.
	 *
	 * @remarks
	 * `citations` address `content`. The content can be the trimmed text that
	 * `useChatDraft` gives to its `onSubmit`, or the draft as the composer holds
	 * it, before the trim. The send moves each citation onto the trimmed text,
	 * and the message holds them on its text part. A citation whose quote is not
	 * at its address goes.
	 */
	send: (content: string, citations?: readonly ChatCitation[]) => Promise<void>
	/**
	 * Regenerates the reply to the last user message, as a new branch beside the
	 * old reply. The old reply, also a failed one, and each turn after it stay
	 * in {@link ChatSend.branches}. No-ops with no user message in the
	 * transcript, or while a send is already in flight. It keeps one identity
	 * for the mount. Do not call it during render.
	 *
	 * @remarks
	 * The old reply hides until the new reply opens. A stop or a failure before
	 * any chunk shows the newest reply that is left.
	 */
	retry: () => Promise<void>
	/**
	 * Sends new content for a prior user message, as a new branch beside it, and
	 * streams a reply from there. The new message takes a new id. The old
	 * message, its reply, and each later turn stay in {@link ChatSend.branches}.
	 * No-ops if `id` doesn't match a shown user message, `content` trims empty,
	 * or a send is already in flight. It keeps one identity for the mount. Do
	 * not call it during render. `citations` address `content`, as they do for
	 * {@link ChatSend.send}.
	 */
	edit: (id: string, content: string, citations?: readonly ChatCitation[]) => Promise<void>
	/**
	 * Answers the open action that `partId` names in the message `messageId`
	 * names, and streams the reply of the agent. The action takes `result` at
	 * once, so it draws its success alert while the reply streams. The
	 * transport gets the action, with its result, and no user message. No-ops
	 * when the part is not an open action, or while a send is in flight. It keeps
	 * one identity for the mount. Give it to the `onActionSubmit` of
	 * {@link ChatTranscript}.
	 */
	submitAction: (messageId: string, partId: string, result: ChatActionResult) => Promise<void>
	/**
	 * Shows the branch that `id` names: a sibling of a message on the shown
	 * path. Each turn below the branch shows as the reader left it. No-ops for
	 * an id that names no such branch, or while a send is in flight. It keeps
	 * one identity for the mount. Give it to the `onBranchChange` of
	 * {@link ChatTranscript}.
	 */
	showBranch: (id: string) => void
	/**
	 * Aborts the in-flight send, retry, or edit, via the {@link ChatTransport}'s
	 * `signal`. No-ops when nothing is in flight. The send ends at once, also
	 * when the transport does not read the signal. Whatever the reply already
	 * landed stays, and a step still running becomes `failed`. A reply that has
	 * no chunk yet goes. `onError` and `onSent` do not fire.
	 */
	stop: () => void
	/**
	 * Escape hatch for direct list edits (e.g. seeding history or clearing).
	 *
	 * @remarks
	 * The list replaces the transcript, so the branches that do not show go. A
	 * message with no id takes a client id, as a seed message does.
	 */
	setMessages: Dispatch<SetStateAction<ChatMessageData[]>>
}

/** The steps of one reply stream that {@link streamReply} calls. @internal */
type ReplySteps = {
	/** Opens the empty reply bubble, after the transport gives its stream. */
	open: () => void
	/** Folds one chunk into the reply. */
	fold: (chunk: ChatReplyChunk) => void
	/** Reports a stream that ended without a stop. */
	sent: () => void
	/** Reports a failure that is not a stop. */
	fail: (error: unknown) => void
	/** Runs on every exit: the last chunk, a stop, or a throw. */
	settle: () => void
}

/** What {@link untilStopped} gives when the stop comes first. @internal */
const STOPPED = Symbol('stopped')

/** A promise that settles with {@link STOPPED} when `signal` aborts. @internal */
function whenStopped(signal: AbortSignal): Promise<typeof STOPPED> {
	return new Promise((resolve) => {
		if (signal.aborted) resolve(STOPPED)
		else signal.addEventListener('abort', () => resolve(STOPPED), { once: true })
	})
}

/**
 * The result of `value`, or {@link STOPPED} when the stop comes first. A stop
 * ends the send at once, also when the transport does not read the signal. A
 * rejection of `value` after the stop has no reader, so it is dropped.
 *
 * @internal
 */
function untilStopped<T>(
	value: Promise<T>,
	stopped: Promise<typeof STOPPED>,
): Promise<T | typeof STOPPED> {
	value.catch(noop)

	return Promise.race([value, stopped])
}

/**
 * Streams one reply from the transport, and calls each step of `steps` in turn.
 * The function is at module scope, because the React Compiler cannot compile a
 * `finally` clause in a hook.
 *
 * @remarks
 * Each wait races the stop. So a stop ends the send at once: before the
 * transport gives its stream, and between two chunks. The stop then calls the
 * `return` of the iterator. The cleanup of a transport, such as the release of
 * a reader, thus runs when the stream next yields. The call is not
 * awaited, because a transport that does not read the signal can wait for a
 * long time.
 *
 * @internal
 */
async function streamReply(
	transport: ChatTransport,
	message: ChatTransportMessage,
	signal: AbortSignal,
	steps: ReplySteps,
): Promise<void> {
	const stopped = whenStopped(signal)

	try {
		const text = chatPartsText(message.parts)

		const stream = await untilStopped(Promise.resolve(transport(text, signal, message)), stopped)

		if (stream === STOPPED) return

		steps.open()

		const iterator = stream[Symbol.asyncIterator]()

		for (;;) {
			const next = await untilStopped(iterator.next(), stopped)

			// A chunk that lands with the stop is dropped, so the bubble stays at
			// the last chunk that it folded before the stop.
			if (next === STOPPED || signal.aborted) {
				Promise.resolve(iterator.return?.()).catch(noop)

				return
			}

			if (next.done) break

			steps.fold(next.value)
		}

		steps.sent()
	} catch (error) {
		// A stop-induced rejection isn't a failure: no failed reply, no onError.
		if (signal.aborted) return

		steps.fail(error)
	} finally {
		steps.settle()
	}
}

/**
 * Drives a chat's message list and streams assistant replies through an injected transport.
 *
 * @remarks
 * `send` optimistically appends the user message, opens an empty assistant
 * bubble, then folds each chunk the {@link ChatTransport} yields into that
 * bubble. A string replaces its running prose, and a part list merges into its
 * blocks by id. {@link ChatSend.retry} and {@link ChatSend.edit} share that
 * same streaming path, re-pointed at the last user message's content, or an
 * edited one. Each adds a branch and keeps the old one, so the hook holds the
 * transcript as a tree. `messages` is the shown path, and
 * {@link ChatSend.showBranch} changes it.
 *
 * Across all three, a transport failure marks the reply `failed` (keyed by id,
 * so other bubbles are untouched). It keeps the user message and what the
 * reply landed, and fires `onError`. {@link ChatSend.stop} aborts whichever of
 * the three is in flight, and does not treat the stop as an error. The bubble
 * keeps its last-folded chunk, and a step still running becomes `failed`.
 *
 * The caller supplies the transport, so this hook makes no assumption about a
 * framework, an endpoint, or a wire format.
 *
 * @param options - See {@link ChatSendOptions}.
 * @returns See {@link ChatSend}.
 */
export function useChatSend({
	initialMessages,
	transport,
	onSent,
	onError,
}: ChatSendOptions): ChatSend {
	const [tree, setTree] = useState(() => toChatTree(seedMessages(initialMessages ?? [], randomId)))

	const messages = tree.path

	// A chunk gives a new tree with the same branches, so the held object stays.
	const branches = useStableValue(
		useMemo(() => chatBranches(tree), [tree]),
		sameBranches,
	)

	// A list rule acts on the shown path, and leaves the hidden branches alone.
	const setPath = useCallback(
		(rule: (path: ChatMessageData[]) => ChatMessageData[]) =>
			setTree((prev) => withPath(prev, rule(prev.path))),
		[],
	)

	useDuplicateSeedIdWarning(initialMessages)

	const [streaming, setStreaming] = useState(false)

	// The in-flight send's controller, so `stop` can reach it; null between sends.
	const controllerRef = useRef<AbortController | null>(null)

	// Streams a reply to `message` onto whatever history send, retry, edit, or
	// submitAction already committed via setTree: the one path all four share.
	const runTransport = useCallback(
		async (message: ChatTransportMessage) => {
			const text = chatPartsText(message.parts)

			setStreaming(true)

			const controller = new AbortController()

			controllerRef.current = controller

			// Minted before the stream, so a failure can name this send's own bubble.
			const replyId = randomId()

			await streamReply(transport, message, controller.signal, {
				open: () => setPath((prev) => openReply(prev, replyId)),
				fold: (chunk) => setPath((prev) => applyReplyChunk(prev, replyId, chunk)),
				// An action submit sends no message of the reader, so it reports none.
				sent: message.action ? noop : () => onSent?.(text),
				fail: (error) => {
					setPath((prev) => failReply(prev, replyId))

					onError?.(error)
				},
				settle: () => {
					// Every exit lands here: the last chunk, a stop, or a throw. So no
					// `tool` block outlives the stream that opened it. A step still marked
					// running would otherwise draw a spinner that nothing stops. A reply
					// that is still empty goes too, so a stop before the first chunk
					// leaves no empty bubble. A failed reply stays, because it says that
					// the send failed. A retry with no reply then shows the reply it hid.
					setTree((prev) =>
						showNewestBranch(
							withPath(prev, dropEmptyReply(failReplyTools(prev.path, replyId), replyId)),
						),
					)

					controllerRef.current = null

					setStreaming(false)
				},
			})
		},
		[transport, onSent, onError, setPath],
	)

	const stop = useCallback(() => {
		controllerRef.current?.abort()
	}, [])

	// A reply that outlives the chat has no reader, so the unmount stops it.
	useEffect(() => () => controllerRef.current?.abort(), [])

	const send = useCallback(
		async (content: string, citations: readonly ChatCitation[] = []) => {
			// The controller and not the `streaming` state: two calls in one tick
			// both read the state of the last render.
			if (controllerRef.current) return

			const text = draftContent(content)

			if (!text) return

			const message = userContent(text, draftCitations(content, citations))

			// Minted outside the updater, which React can run more than once.
			const userId = randomId()

			setPath((prev) => appendUserMessage(prev, userId, message))

			await runTransport({ parts: toChatParts(message) })
		},
		[runTransport, setPath],
	)

	// Both read the messages of the last commit, but keep one identity, so a row
	// action that lists them does not change on each streamed chunk.
	const retry = useStableEvent(async () => {
		if (controllerRef.current) return

		const lastUser = findLastUserMessage(messages)

		if (!lastUser) return

		setTree(branchLastReply)

		// The content and not its text, so the citations of the question go again.
		await runTransport({ parts: toChatParts(lastUser.content) })
	})

	const edit = useStableEvent(
		async (id: string, content: string, citations: readonly ChatCitation[] = []) => {
			if (controllerRef.current) return

			const text = draftContent(content)

			if (!text) return

			if (!findUserMessage(messages, id)) return

			const message = userContent(text, draftCitations(content, citations))

			// Minted outside the updater, which React can run more than once.
			const branchId = randomId()

			setTree((prev) => branchEditedMessage(prev, id, branchId, message))

			await runTransport({ parts: toChatParts(message) })
		},
	)

	const submitAction = useStableEvent(
		async (messageId: string, partId: string, result: ChatActionResult) => {
			if (controllerRef.current) return

			const action = findOpenAction(messages, messageId, partId)

			if (!action) return

			setPath((prev) => resolveAction(prev, messageId, partId, result))

			await runTransport({ parts: [], action: { messageId, part: { ...action, result } } })
		},
	)

	// A switch while a reply streams would take that reply off the shown path.
	const showBranch = useCallback((id: string) => {
		if (controllerRef.current) return

		setTree((prev) => showChatBranch(prev, id))
	}, [])

	// The fork of a branch is keyed by an id, so each message takes one. The ids
	// are minted in the updater, because only the updater reads the list that an
	// updater function gives. A second run of the updater mints ids that no
	// state keeps.
	const setMessages = useCallback<Dispatch<SetStateAction<ChatMessageData[]>>>(
		(action) =>
			setTree((prev) =>
				toChatTree(
					seedMessages(typeof action === 'function' ? action(prev.path) : action, randomId),
				),
			),
		[],
	)

	return {
		messages,
		branches,
		streaming,
		send,
		retry,
		edit,
		submitAction,
		showBranch,
		stop,
		setMessages,
	}
}
