'use client'

import { ArrowDown } from 'lucide-react'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { memo, useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { IconButton } from '../../components/icon-button'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { useA11yAnnouncements } from '../../hooks/a11y/use-a11y-announcements'
import { useMediaQuery } from '../../hooks/use-media-query'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import {
	createKeyFinder,
	useVirtualFocusKeep,
} from '../../primitives/virtual/use-virtual-focus-keep'
import { useVirtualTabReveal } from '../../primitives/virtual/use-virtual-tab-reveal'
import { useVirtualWindow } from '../../primitives/virtual/use-virtual-window'
import { OVERSCAN, WINDOW_ABOVE } from '../../primitives/virtual/virtual-policy'
import { k } from '../../recipes/kata/chat-transcript'
import type { ChatMessageContextMenuOptions } from './chat-message'
import { ChatMessage } from './chat-message'
import { ChatRowContext } from './context'
import { describeTranscript } from './engine/chat-announcements'
import type { ChatBranch } from './engine/chat-branch/types'
import type { ChatActionResult } from './engine/chat-content/types'
import type { ChatMessageData } from './engine/types'
import { useChatPin } from './use-chat-pin'
import { useChatTranscriptItemKey } from './use-chat-transcript-item-key'
import { useChatTranscriptStatus } from './use-chat-transcript-status'

const labels = defineMessages({
	conversation: {
		id: 'ui.chat.conversation',
		defaultMessage: 'Conversation',
		description:
			'The name of the scrolling list of the messages of a chat. A screen reader reads it when the focus goes to the list.',
	},
	newest: {
		id: 'ui.chat.newest',
		defaultMessage: 'Go to the newest message',
		description:
			'The name of the button that scrolls a chat back down to its newest message. It shows when the reader has scrolled up.',
	},
})

/**
 * The first guess at a row's height, in pixels: one short bubble, its
 * timestamp, and the gap above it. Each row measures its real height when it
 * renders, so this only places the rows that have not rendered yet.
 *
 * @internal
 */
const ESTIMATED_ROW_HEIGHT = 96

/**
 * The newest rows that a long transcript keeps mounted, at each scroll offset.
 *
 * @remarks
 * The window is empty until the scroll container has measured: in a server
 * render, in the hydration render, in jsdom, and under a `display: none`
 * ancestor. The tail holds the end in each of them. The server paint thus
 * opens on the newest rows, and the hydration keeps those rows.
 *
 * @internal
 */
const TAIL_ROWS = 20

/**
 * Props for {@link ChatTranscript}. The scroll `<div>` takes the rest. The
 * transcript writes its rows itself, so it takes no `children`.
 */
export type ChatTranscriptProps = Omit<ComponentProps<'div'>, 'children' | 'contextMenu'> & {
	/**
	 * The transcript, oldest first. Give each message an `id`: the window keys
	 * each row and each measured height by it. A message with no id falls back
	 * to its index, which goes stale when messages are inserted above it.
	 */
	messages: ChatMessageData[]
	/**
	 * Marks the last message as a streaming reply when it is an assistant bubble.
	 * @defaultValue false
	 */
	streaming?: boolean
	/**
	 * The id of the message that the composer edits. A ring marks that message,
	 * as the `editing` of {@link ChatMessage} tells.
	 */
	editingId?: string
	/**
	 * The menu of one message, with Copy by default, as the `contextMenu` of
	 * {@link ChatMessage} tells. The transcript calls it for each row that it
	 * renders and gives the result to that message. Return `items` for the
	 * actions of the message, such as Edit and Retry, and `undefined` for the
	 * default menu alone. Return `false`, or pass `false` here for each
	 * message, to keep the native menu of the browser.
	 */
	contextMenu?:
		| ((message: ChatMessageData) => boolean | ChatMessageContextMenuOptions | undefined)
		| false
	/**
	 * The branches on the path that `messages` holds, by the id of the message
	 * that shows, as the `branches` of `useChatSend` gives them. A message with
	 * an entry of more than one branch shows a switcher below its bubble. Keep
	 * the identity stable while the branches stay the same.
	 */
	branches?: Readonly<Record<string, ChatBranch>>
	/**
	 * Fires with the id of the branch that the reader selects in the switcher of a
	 * message, as the `showBranch` of `useChatSend` takes it. Each switcher is
	 * off while `streaming`.
	 */
	onBranchChange?: (id: string) => void
	/**
	 * Fires with the id of a message, the id of an `action` block in it, and
	 * the result that the reader submitted, as the `submitAction` of
	 * `useChatSend` takes them. Without it, and while `streaming`, each action
	 * draws read-only.
	 */
	onActionSubmit?: (messageId: string, partId: string, result: ChatActionResult) => void
	/**
	 * Fires when the reader presses the Retry button of the last message, a
	 * failed reply, as the `retry` of `useChatSend` takes it. Without it, and
	 * while `streaming`, the failed reply shows no button.
	 */
	onRetry?: () => void
}

/** Props for {@link ChatTranscriptRow}. @internal */
type ChatTranscriptRowProps = Pick<
	ChatTranscriptProps,
	'contextMenu' | 'onBranchChange' | 'onActionSubmit' | 'onRetry'
> & {
	message: ChatMessageData
	/** The position of the message, which the window reads from `data-index`. */
	index: number
	/** The measure ref of the window. It keeps its identity. */
	ref: (node: Element | null) => void
	/** The gap above the message. */
	className: string
	streaming: boolean
	editing: boolean
	branch: ChatBranch | undefined
}

/**
 * The message of one row. The message is the row: the window measures its
 * root, so no box wraps it. It calls the row callbacks of the transcript, and
 * it is memoized on its props. A chunk keeps the object of each settled
 * message, so a settled row skips its render, also when it has a menu. That
 * holds while the callbacks keep their identity.
 *
 * @internal
 */
const ChatTranscriptRow = memo(function ChatTranscriptRow({
	message,
	index,
	ref,
	className,
	streaming,
	editing,
	contextMenu,
	branch,
	onBranchChange,
	onActionSubmit,
	onRetry,
}: ChatTranscriptRowProps) {
	const { id } = message

	// Bound to the id of the message, so the bubble keeps one answer while the
	// id and the answer of the transcript stay the same.
	const actionSubmit = useMemo(
		() =>
			id && onActionSubmit
				? (partId: string, result: ChatActionResult) => onActionSubmit(id, partId, result)
				: undefined,
		[id, onActionSubmit],
	)

	return (
		<ChatMessage
			ref={ref}
			data-index={index}
			className={className}
			sender={message.sender}
			streaming={streaming}
			editing={editing}
			edited={message.edited}
			revised={message.revised}
			onActionSubmit={actionSubmit}
			failed={message.failed}
			onRetry={onRetry}
			timestamp={message.timestamp}
			contextMenu={contextMenu === false ? false : contextMenu?.(message)}
			branch={branch}
			onBranchChange={onBranchChange}
		>
			{message.content}
		</ChatMessage>
	)
})

/**
 * A chat transcript pinned to its newest message. A long transcript renders a
 * window over its messages.
 *
 * @remarks
 * Each message's `sender` reaches {@link ChatMessage} unchanged, because the data
 * and the component spell the speaker axis the same way. When `streaming`, only
 * the last message streams, and only when it is an assistant bubble.
 *
 * A transcript of up to 100 messages renders each row. A longer transcript
 * renders the rows near the viewport, through the measured path of
 * {@link useVirtualWindow}, and spacers stand in for the others. Its newest 20
 * rows stay mounted. The server paint holds them, so the hydration keeps them.
 * The row that holds the focus also stays mounted (`useVirtualFocusKeep`), so
 * a scroll does not take the focus out of the transcript. A Tab from that row
 * first brings it into view (`useVirtualTabReveal`). A print renders each
 * row. A streamed chunk re-renders the rows that render,
 * not the whole transcript.
 *
 * Each row measures its real height. A bubble that wraps, a step a reader
 * opens, and an embed that draws thus move the rows below them. The window keys
 * each row by its message `id`. A chunk keeps the ids, so the window keeps each
 * row position and does not rebuild them.
 *
 * The transcript scrolls only on the block axis. It opens at its newest row with
 * no animation, and it is then pinned to the end. The server paint opens there
 * too, in each browser. A reader who scrolled the server paint before the
 * hydration keeps that place.
 *
 * While the transcript is pinned, a new row smooth-scrolls into view, and a
 * row that grows keeps the end in view. The pin is the intent of the reader,
 * not the scroll position. Thus the transcript also follows a reply that opens
 * while the glide to the last message runs.
 *
 * Only a scroll of the reader toward the start releases the pin. A reader who
 * scrolled up to read is thus not pulled down. A transcript that gets back to
 * its end is pinned again: by a scroll, or by content that no longer overflows,
 * as after a branch switch. Any other move or resize that leaves a pinned
 * transcript short of its end takes it back there. That includes a correction
 * of the window as rows measure, a row that grows, and a viewport that gets
 * shorter. The reader's own message pins the transcript, wherever the reader
 * had scrolled, because the reader sent it. The turns that a branch switch
 * shows are not new, so a switch does not move a reader who scrolled up.
 *
 * The scroll goes through the window, not through `scrollTop`. The total height
 * moves as rows measure, so a scroll written against `scrollHeight` drifts.
 * Mount the transcript fresh per conversation (e.g. `key`ed on its id), so a
 * switch does not start from the old scroll position.
 *
 * While the pin is released, a button at the bottom edge goes to the newest
 * message. Thus a reply that grows below the view does not go unseen. The press
 * pins the transcript again. After the press, the focus goes to the
 * transcript, which is a tab stop while it overflows.
 *
 * `contextMenu` gives each row the menu of a {@link ChatMessage}. Each message
 * has a menu with Copy unless `contextMenu` is `false`. The transcript calls
 * the callback only for the rows that it renders. Keep its identity stable, as
 * with `useCallback`, so a streamed chunk does not render the settled rows
 * again.
 *
 * `onRetry` gives the last message the Retry button of {@link ChatMessage}
 * when that message is a failed reply. The button does not show while
 * `streaming`. A press moves the focus to the bubble of the message above the
 * failed reply, because the retry removes the reply and its button.
 *
 * `branches` gives a message the switcher of {@link ChatMessage}. The row of a
 * message with branches takes the key of its oldest branch, so a switch keeps
 * the row, and the focus in the switcher. The rows below it take the keys of
 * the turns that the branch shows. Each switcher is off while `streaming`, so
 * the reply that streams stays on the shown path.
 *
 * The window changes what an embed's `mount` policy can promise. In a long
 * transcript, a row that leaves the window unmounts, with the views in it.
 * Under `lazy`, an embed the reader reached draws at once when its row returns,
 * because {@link ChatEmbedProvider} remembers it. The state the view held is
 * gone. The transcript cannot honor `always`: a view mounts only while its row
 * renders.
 *
 * The streaming dots are visual only, so a reader who cannot see them is told the same
 * things through the shared live region (WCAG 4.1.3). Those are that a reply
 * started, and the reply once it settles. The region never speaks a chunk. A
 * reply rewrites itself many times a second, and a region that read every
 * rewrite would be worse than silence. An embedded view is counted rather than
 * read, because a chart ships its own hidden data table and the readout belongs
 * there.
 *
 * The transcript is a `log` named "Conversation", in the language of the
 * reader. It is a tab stop while it overflows, so a screen reader reads that
 * name when the focus goes to it. Pass `aria-label` or `aria-labelledby` to
 * give another name.
 *
 * The `aria-live` of the `log` is deliberately `off`. The role
 * says what the region is, so a reader can find it and knows entries arrive in
 * order. Leaving it live as well would put a second channel over one reply and
 * read it twice, once per streamed rewrite and once settled.
 *
 * The `log` of a long transcript holds a slice of it, not all of it. A reader who
 * walks the region by virtual cursor finds the rows near the viewport and the
 * newest rows, newest last.
 * Rows outside the slice render as the reader scrolls to them. The spacers are
 * hidden from assistive technology. The announcer is unaffected, because it
 * speaks a string and does not read the region.
 *
 * A switch of a branch speaks the new position of the switched message, such as
 * "Version 2 of 3". The path below that message changes, but its last reply is
 * not new, so the transcript does not speak it.
 *
 * A transcript that mounts with its history in hand announces nothing, because
 * the announcer baselines its first status. One whose `messages` arrive after
 * mount announces the last reply, which is right: from the reader's side, a
 * reply just landed.
 */
export function ChatTranscript({
	messages,
	streaming,
	editingId,
	contextMenu,
	branches,
	onBranchChange,
	onActionSubmit,
	onRetry,
	className,
	ref,
	...props
}: ChatTranscriptProps) {
	const containerRef = useRef<HTMLDivElement>(null)

	// Safari does not focus a scroller, so the hook gives the transcript a tab
	// stop while it overflows. The hook takes no label, so the `log` role stays.
	// The element carries its name itself.
	const scrollRegionRef = useScrollRegion()

	// The window reads `containerRef`, so a consumer `ref` joins it.
	const setContainer = useComposedRefs(containerRef, scrollRegionRef, ref)

	const count = messages.length

	// A streamed chunk keeps the ids, so the key getter keeps its identity.
	const getItemKey = useChatTranscriptItemKey(messages, branches)

	const intl = useIntl()

	// A switch speaks its position from the switcher, so the transcript holds the
	// status that it spoke before the switch.
	const { status, hold } = useChatTranscriptStatus(
		describeTranscript(intl, messages, streaming),
		messages,
	)

	const switchBranch = useStableEvent((id: string) => {
		hold(id)

		onBranchChange?.(id)
	})

	// The switchers are off while a reply streams, because `useChatSend` ignores a
	// switch then. A button that looks live and does nothing would mislead.
	const branchChange = streaming === true || !onBranchChange ? undefined : switchBranch

	const submitAction = useStableEvent(
		(messageId: string, partId: string, result: ChatActionResult) =>
			onActionSubmit?.(messageId, partId, result),
	)

	// The asks are read-only while a reply streams, as the switchers are off,
	// because `useChatSend` ignores a submit then.
	const actionSubmit = streaming === true || !onActionSubmit ? undefined : submitAction

	// A retry removes the failed reply with its button. The focus thus goes to
	// the bubble above the reply, and does not fall to the body. The newest rows
	// stay mounted, so that bubble is in the DOM.
	const retry = useStableEvent(() => {
		const bubbles = containerRef.current?.querySelectorAll<HTMLElement>(
			'[data-slot="chat-message-bubble"]',
		)

		focusFromInput(bubbles?.[bubbles.length - 2] ?? containerRef.current, { preventScroll: true })

		onRetry?.()
	})

	// Only the last message can retry, because `retry` of `useChatSend` asks
	// again for the reply to the last message of the reader. The button does not
	// show while a reply streams, because `useChatSend` ignores a retry then.
	const last = messages[count - 1]

	const lastRetry =
		streaming === true || !onRetry || last?.sender !== 'assistant' || !last.failed
			? undefined
			: retry

	const getScrollElement = useCallback(() => containerRef.current, [])

	// How far the reader sat above the end at the mount, or `null` in the mount
	// render. Until then the transcript is the reversed column of the initial
	// target (`k().base`), and its scroll offset counts down from 0 at the end.
	// The server paint thus opens at the end, and a scroll of the reader before
	// the hydration stays. The commit that reads it and the commit that opens
	// both run before the paint.
	const [mountOffset, setMountOffset] = useState<number | null>(null)

	// The read comes before the window attaches, because the window writes its
	// own offset to the scroller then.
	useLayoutEffect(() => {
		if (mountOffset === null) setMountOffset(-(containerRef.current?.scrollTop ?? 0))
	}, [mountOffset])

	const printing = useMediaQuery('print')

	// The window keeps its tail mounted: each row up to `WINDOW_ABOVE`, and the
	// newest `TAIL_ROWS` past it. A print keeps each row.
	const tailStart = count > WINDOW_ABOVE && !printing ? count - TAIL_ROWS : 0

	const tail = useMemo(
		() => Array.from({ length: count - tailStart }, (_, i) => tailStart + i),
		[count, tailStart],
	)

	const findIndex = useMemo(() => createKeyFinder(count, getItemKey), [count, getItemKey])

	// The row that holds the focus stays mounted when a scroll moves it out of
	// the window, as a control in a bubble can hold the focus. A transcript that
	// keeps each row needs no more.
	const { keep: focusKeep } = useVirtualFocusKeep(containerRef, {
		getItemKey,
		findIndex,
		enabled: tailStart > 0,
	})

	// The end anchor keeps a pinned transcript at its end while a row grows. The
	// append rule below follows a new row. Where the anchor does not hold the end,
	// as on iOS, the pin takes the transcript back there.
	const { virtualItems, topSpacer, bottomSpacer, gaps, scrollToIndex, reveal, measureRef } =
		useVirtualWindow({
			count,
			getScrollElement,
			estimateSize: ESTIMATED_ROW_HEIGHT,
			overscan: OVERSCAN,
			getItemKey,
			anchorTo: 'end',
			keep: [...tail, ...focusKeep],
		})

	// A Tab from the focused row out of view first brings it into view, so the
	// focus goes on to the next message, not to the first message in view.
	useVirtualTabReveal(containerRef, reveal, tailStart > 0)

	// The rows and the spacers. A resize of them moves the end.
	const contentRef = useRef<HTMLDivElement>(null)

	// Every scroll of the transcript goes to the end of its newest row.
	const pin = useChatPin({
		containerRef,
		contentRef,
		goToEnd: (behavior) => scrollToIndex(count - 1, { align: 'end', behavior }),
	})

	// Whether the transcript opened at its end (below).
	const opened = useRef(false)

	// The newest message as the last commit held it, by its id, or by its index
	// when it has no id. The key of its row does not name it, because a switch
	// to another branch keeps that key.
	const newestId = last?.id || count - 1

	const newest = useRef(newestId)

	// The pin follows each new row. The rules decide whether it glides.
	useLayoutEffect(() => {
		const before = newest.current

		newest.current = newestId

		if (!opened.current || newestId === before) return

		// A new row comes after the old newest message. A switch to another branch
		// takes that message off the path, so the rows that it shows are not new.
		const at = messages.findLastIndex((message, index) => (message.id || index) === before)

		if (at === -1) return

		// One commit can hold the reader's message and the reply that opened
		// after it, so every row after the old newest counts, not just the last.
		pin.arrive(messages.slice(at + 1).some((message) => message.sender === 'user'))
	})

	// The transcript opens once it has rows, with no glide, also when its history
	// arrives after the mount. The rule above runs first, so the rows that open it
	// do not count as new.
	useLayoutEffect(() => {
		if (opened.current || mountOffset === null || count === 0) return

		opened.current = true

		pin.open(mountOffset)
	})

	const slots = k()

	useA11yAnnouncements(status)

	// The button leaves as the glide starts, so the focus goes to the transcript
	// and does not fall to the body.
	const goToNewest = () => {
		pin.goToNewest()

		focusFromInput(containerRef.current, { preventScroll: true })
	}

	const renderRow = (index: number) => {
		const message = messages[index]

		if (!message) return null

		const key = getItemKey(index)

		const branch = message.id ? branches?.[message.id] : undefined

		return (
			<ChatRowContext key={key} value={key}>
				<ChatTranscriptRow
					ref={measureRef}
					index={index}
					className={index === 0 ? cn(slots.row, slots.first) : slots.row}
					message={message}
					streaming={streaming === true && message.sender === 'assistant' && index === count - 1}
					editing={editingId !== undefined && message.id === editingId}
					contextMenu={contextMenu}
					branch={branch}
					onBranchChange={branch && branchChange}
					onActionSubmit={actionSubmit}
					onRetry={index === count - 1 ? lastRetry : undefined}
				/>
			</ChatRowContext>
		)
	}

	// Until the window holds rows, the tail stands in, below a spacer at the
	// estimate of each row above it. The window that follows keeps the tail, so
	// the rows of the server paint stay.
	const standIn = virtualItems.length === 0

	const rows = standIn
		? tail.map(renderRow)
		: virtualItems.flatMap((item, at) => {
				const gap = gaps[at] ?? 0

				const row = renderRow(item.index)

				return gap > 0
					? [<div key={`gap:${item.key}`} aria-hidden="true" style={{ height: gap }} />, row]
					: row
			})

	const spacerAbove = standIn ? tailStart * ESTIMATED_ROW_HEIGHT : topSpacer

	return (
		<div
			data-slot="chat-transcript"
			// A tab stop while it overflows, so it has a name. A consumer name replaces it.
			aria-label={intl.formatMessage(labels.conversation)}
			{...props}
			ref={setContainer}
			role="log"
			aria-live="off"
			className={cn(slots.base, className)}
		>
			<div
				ref={contentRef}
				data-initial-target={dataAttr(mountOffset === null)}
				className={slots.rows}
			>
				{spacerAbove > 0 && <div aria-hidden="true" style={{ height: spacerAbove }} />}
				{rows}
				{!standIn && bottomSpacer > 0 && (
					<div aria-hidden="true" style={{ height: bottomSpacer }} />
				)}
			</div>
			{!pin.pinned && (
				<div data-slot="chat-transcript-newest" className={slots.newest.base}>
					<IconButton
						variant="plain"
						size="sm"
						aria-label={intl.formatMessage(labels.newest)}
						icon={ArrowDown}
						className={slots.newest.button}
						onClick={goToNewest}
					/>
				</div>
			)}
		</div>
	)
}
