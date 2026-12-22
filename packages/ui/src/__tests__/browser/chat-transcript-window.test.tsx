import { _resetIOSDetectionForTests } from '@tanstack/virtual-core'
import { useState } from 'react'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { commands, page, userEvent } from 'vitest/browser'
import type { ChatEmbedRenderer, ChatMessageData } from '../../modules/chat'
import { ChatEmbedProvider, ChatTranscript } from '../../modules/chat'
import { frames, present, renderUI, waitFor } from '../helpers'
import { hasIntermediate, settledValue } from './helpers/sample'
import { budget } from './helpers/wall-clock'

/**
 * The transcript's window, in a real browser.
 *
 * A transcript of more than 100 messages renders the rows near its viewport
 * and its newest 20 rows. It pins to its newest row through the virtualizer. Each rule here is layout: a row height, a scroll
 * offset, a view that comes into sight. jsdom lays nothing out, so its window
 * never holds a row. These cases prove the pin on mount, the pin through a
 * streamed chunk, the follow while new rows measure, and the pin on the
 * reader's own message. They also prove the embed memory that outlives a row.
 */

const HEIGHT = 300

/** The user agent of Safari on an iPhone, which turns on the iOS path of the virtualizer. */
const IOS_USER_AGENT =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1'

/**
 * The budget of a wait for a smooth follow to land.
 *
 * The suite budget is 1s on a dev machine, and a follow can take longer than
 * that. Each time a row measures, the follow target moves. While the target is
 * more than one viewport away, the virtualizer then starts a new smooth scroll,
 * and the browser starts its curve again. On an idle machine, a long follow
 * took most of the suite budget. With a busy main thread, it took longer, and
 * the wait failed on the last few pixels of the travel.
 */
const FOLLOW = budget(3_000)

/** Filler that wraps to a number of lines set by the index, so no two rows share a height. */
const filler = (index: number) =>
	Array.from({ length: 1 + (index % 5) * 6 }, () => 'late stops rose').join(' ')

const history = (count: number): ChatMessageData[] =>
	Array.from({ length: count }, (_, index) => ({
		id: `m-${index}`,
		sender: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
		content: `Message ${index}. ${filler(index)}`,
	}))

/** A bounded transcript, as an app shell gives one. */
function Frame({
	messages,
	streaming,
	height = HEIGHT,
}: {
	messages: ChatMessageData[]
	streaming?: boolean
	height?: number
}) {
	return (
		<div className="flex flex-col" style={{ height, width: 480 }}>
			<ChatTranscript messages={messages} streaming={streaming} />
		</div>
	)
}

function getTranscript(container: HTMLElement) {
	const transcript = container.querySelector<HTMLElement>('[data-slot="chat-transcript"]')

	if (!transcript) throw new Error('transcript not found')

	return transcript
}

const getRows = (container: HTMLElement) =>
	Array.from(container.querySelectorAll<HTMLElement>('[data-slot="chat-message"]'))

/** How far the transcript sits above its own end, in pixels. */
function distanceFromEnd(transcript: HTMLElement) {
	return transcript.scrollHeight - transcript.clientHeight - transcript.scrollTop
}

/** Whether the row holding `text` is inside the transcript's viewport, bottom edge included. */
function showsEnd(transcript: HTMLElement, text: string) {
	const row = getRows(transcript).find((candidate) => candidate.textContent?.includes(text))

	if (!row) return false

	const box = transcript.getBoundingClientRect()

	const rect = row.getBoundingClientRect()

	return rect.bottom <= box.bottom + 1 && rect.bottom > box.top
}

/** Asserts that the transcript sits at its end, with the row that holds `text` in view. */
const atEnd = vi.defineHelper((transcript: HTMLElement, text: string) => {
	expect(distanceFromEnd(transcript)).toBeLessThanOrEqual(1)

	expect(showsEnd(transcript, text)).toBe(true)
})

/** Renders a bounded transcript of `messages`, and waits until it sits at its end. */
const mountAtEnd = vi.defineHelper(async (messages: ChatMessageData[], streaming?: boolean) => {
	const view = renderUI(<Frame messages={messages} streaming={streaming} />)

	const transcript = getTranscript(view.container)

	await waitFor(() => expect(distanceFromEnd(transcript)).toBeLessThanOrEqual(1))

	return { ...view, transcript }
})

/**
 * Waits until the transcript sits at its end, and its window knows that.
 *
 * The window reads its offset from the `scroll` event, not from `scrollTop`.
 * The browser sends the event at the next frame after the pin writes
 * `scrollTop`, so until then the window holds the old offset. It places its
 * rows for that offset, and it does not follow an append. Call this straight
 * after the render, so that the listener is in place before the event.
 */
const landed = vi.defineHelper(async (transcript: HTMLElement) => {
	let reported: number | null = null

	const record = () => {
		reported = transcript.scrollTop
	}

	transcript.addEventListener('scroll', record)

	try {
		await waitFor(() => {
			expect(distanceFromEnd(transcript)).toBeLessThanOrEqual(1)

			expect(reported).toBe(transcript.scrollTop)
		})
	} finally {
		transcript.removeEventListener('scroll', record)
	}
})

/**
 * Scrolls the transcript to `top` as the reader does, and waits for the window
 * to follow. The wheel event marks the scroll as the reader's.
 */
async function scrollTo(transcript: HTMLElement, top: number) {
	transcript.dispatchEvent(new WheelEvent('wheel', { deltaY: top - transcript.scrollTop }))

	transcript.scrollTop = top

	transcript.dispatchEvent(new Event('scroll'))

	await frames()
}

describe('the transcript window', () => {
	it('opens at its newest row, and renders a window rather than every row', async () => {
		const messages = history(500)

		const { container } = renderUI(<Frame messages={messages} />)

		const transcript = getTranscript(container)

		await waitFor(() => {
			expect(transcript.scrollTop).toBeGreaterThan(0)

			expect(distanceFromEnd(transcript)).toBeLessThanOrEqual(1)

			expect(showsEnd(transcript, 'Message 499.')).toBe(true)
		})

		expect(getRows(container).length).toBeLessThan(40)

		// The pin holds once the rows in view have measured, not only at the first write.
		expect(await settledValue(() => distanceFromEnd(transcript))).toBeLessThanOrEqual(1)
	})

	it('keeps its newest 20 rows mounted while the reader reads the start', async () => {
		const { container, transcript } = await mountAtEnd(history(200))

		await scrollTo(transcript, 0)

		const read = () => getRows(container).map((row) => row.textContent ?? '')

		await waitFor(() => expect(read().some((text) => text.includes('Message 0.'))).toBe(true))

		const texts = read()

		for (let index = 180; index < 200; index++) {
			expect(texts.some((text) => text.includes(`Message ${index}.`))).toBe(true)
		}

		expect(texts.some((text) => text.includes('Message 179.'))).toBe(false)
	})

	it('keeps the row that holds the focus when a scroll moves it out of view', async () => {
		const messages = history(200).map((message, index) =>
			index === 2 ? { ...message, content: `${message.content} [Source](#source)` } : message,
		)

		const { container, transcript } = await mountAtEnd(messages)

		await scrollTo(transcript, 0)

		const link = await waitFor(() =>
			present(container.querySelector<HTMLElement>('a[href="#source"]'), 'the link'),
		)

		link.focus()

		await scrollTo(transcript, transcript.scrollHeight / 2)

		const texts = getRows(container).map((row) => row.textContent ?? '')

		expect(texts.some((text) => text.includes('Message 0.'))).toBe(false)

		expect(link.isConnected).toBe(true)

		expect(document.activeElement).toBe(link)

		// The window adds the height of the rows that do not render after the kept
		// row, so the rows of the window are in view.
		const box = transcript.getBoundingClientRect()

		const kept = link.closest('[data-slot="chat-message"]')

		const inView = getRows(container).filter((row) => {
			const rect = row.getBoundingClientRect()

			return row !== kept && rect.bottom > box.top && rect.top < box.bottom
		})

		expect(inView.length).toBeGreaterThan(0)

		expect(kept?.getBoundingClientRect().bottom).toBeLessThanOrEqual(box.top)
	})

	it('tabs from the focused row out of view to the next message', async () => {
		const messages = history(200).map((message, index) =>
			index === 3 ? { ...message, content: `${message.content} [Source](#source)` } : message,
		)

		const { container, transcript } = await mountAtEnd(messages)

		await scrollTo(transcript, 0)

		// The last tab stop of message 2, so the next Tab leaves the message.
		const row = await waitFor(() =>
			present(
				container.querySelector<HTMLElement>('[data-slot="chat-message"][data-index="2"]'),
				'message 2',
			),
		)

		const stops = row.querySelectorAll<HTMLElement>(
			'a[href], button:not([disabled]), [tabindex="0"]',
		)

		const last = present(stops[stops.length - 1] ?? row, 'the last stop')

		last.focus()

		await scrollTo(transcript, transcript.scrollHeight / 2)

		await userEvent.keyboard('{Tab}')

		expect(
			document.activeElement?.closest('[data-slot="chat-message"]')?.getAttribute('data-index'),
		).toBe('3')
	})

	it('jumps to the end, with no glide, when its history arrives after the mount', async () => {
		const { container, rerender } = renderUI(<Frame messages={[]} />)

		const transcript = getTranscript(container)

		await frames(2)

		const offsets: number[] = []

		const record = () => offsets.push(transcript.scrollTop)

		transcript.addEventListener('scroll', record)

		onTestFinished(() => transcript.removeEventListener('scroll', record))

		rerender(<Frame messages={history(200)} />)

		// The jump lands before the paint, so the end is in view at once.
		expect(distanceFromEnd(transcript)).toBeLessThanOrEqual(1)

		await waitFor(() => atEnd(transcript, 'Message 199.'))

		// A glide sends scroll events on its way: a jump sends none short of the end.
		const end = transcript.scrollHeight - transcript.clientHeight

		expect(offsets.filter((offset) => offset < end - 1 && offset > 0)).toEqual([])
	})

	it('renders each row of a transcript of 100 messages', async () => {
		const { container } = await mountAtEnd(history(100))

		expect(getRows(container)).toHaveLength(100)
	})

	it('keeps the end in view while a streamed chunk grows the last row', async () => {
		const messages = history(200)

		const withReply = (content: string): ChatMessageData[] => [
			...messages,
			{ id: 'reply', sender: 'assistant', content },
		]

		const { rerender, transcript } = await mountAtEnd(withReply('Late'), true)

		const before = transcript.scrollHeight

		// The count does not change: only the last row's content grows, chunk by chunk.
		for (let chunk = 1; chunk <= 4; chunk++) {
			rerender(
				<Frame messages={withReply(`Late ${filler(4).repeat(chunk)} end-${chunk}`)} streaming />,
			)

			await waitFor(() => atEnd(transcript, `end-${chunk}`))
		}

		expect(transcript.scrollHeight).toBeGreaterThan(before + HEIGHT)
	})

	// A measurement at the end moves the scroll offset, and the window moves with
	// it. A growth unmounts rows above the window. A shrink mounts rows there. The
	// render must not change the observed rows inside the `ResizeObserver` callback.
	it('moves the window for a resized last row with no ResizeObserver loop error', async () => {
		const messages = history(200)

		const withReply = (chunks: number): ChatMessageData[] => [
			...messages,
			{
				id: 'reply',
				sender: 'assistant',
				content: `Late ${filler(4).repeat(chunks)} end-${chunks}`,
			},
		]

		const errors: string[] = []

		const record = (event: ErrorEvent) => {
			errors.push(event.message)
		}

		window.addEventListener('error', record)

		onTestFinished(() => window.removeEventListener('error', record))

		const { container, rerender } = renderUI(<Frame messages={withReply(1)} streaming />)

		const transcript = getTranscript(container)

		await landed(transcript)

		for (const chunks of [4, 6, 3, 0]) {
			rerender(<Frame messages={withReply(chunks)} streaming />)

			await waitFor(() => atEnd(transcript, `end-${chunks}`))

			await frames()
		}

		expect(errors).toEqual([])
	})

	it('follows new rows smoothly while they measure, and lands on the newest', async () => {
		const messages = history(200)

		const { container, rerender } = renderUI(<Frame messages={messages} />)

		const transcript = getTranscript(container)

		// The follow acts only when the window knows that the reader sits at the end.
		await landed(transcript)

		const start = transcript.scrollTop

		// Five rows, each far taller than the estimate, so the target moves as they measure.
		const appended: ChatMessageData[] = Array.from({ length: 5 }, (_, index) => ({
			id: `new-${index}`,
			sender: 'assistant' as const,
			content: `New ${index}. ${filler(4).repeat(3)}`,
		}))

		const offsets: number[] = []

		let sampling = true

		const sample = () => {
			offsets.push(transcript.scrollTop)

			if (sampling) requestAnimationFrame(sample)
		}

		requestAnimationFrame(sample)

		// A failed wait below skips the stop, and the loop then runs on into the
		// next cases of the page.
		onTestFinished(() => {
			sampling = false
		})

		rerender(<Frame messages={[...messages, ...appended]} />)

		await waitFor(() => atEnd(transcript, 'New 4.'), { timeout: FOLLOW })

		sampling = false

		const end = transcript.scrollTop

		// A travel, not a jump: at least one frame sat between the old end and the new one.
		expect(hasIntermediate(offsets, start, end)).toBe(true)

		// It stays landed once every new row has measured.
		expect(await settledValue(() => distanceFromEnd(transcript))).toBeLessThanOrEqual(1)
	})

	it('leaves a reader who scrolled up where they are when a row arrives', async () => {
		// The newest message is of the reader, so a rule that counts it as new
		// takes the reader to the end.
		const messages = history(199)

		const { rerender, transcript } = await mountAtEnd(messages)

		await scrollTo(transcript, transcript.scrollTop - 1_000)

		// The rows above the jump measure over the next frames, and each measure
		// can move the offset. Read it once they stop.
		const reading = await settledValue(() => transcript.scrollTop, { frames: 3 })

		rerender(
			<Frame messages={[...messages, { id: 'late', sender: 'assistant', content: 'Late.' }]} />,
		)

		const after = await settledValue(() => transcript.scrollTop, { frames: 3 })

		expect(Math.abs(after - reading)).toBeLessThanOrEqual(1)
	})

	it.each([
		['with an id', history(200)],
		['with no id', history(200).map(({ id: _, ...message }) => message)],
	])(
		'takes a reader who scrolled up to the end when their own message arrives, in a transcript %s',
		async (_, messages) => {
			const { rerender, transcript } = await mountAtEnd(messages)

			await scrollTo(transcript, transcript.scrollTop - 1_000)

			expect(distanceFromEnd(transcript)).toBeGreaterThan(HEIGHT)

			rerender(<Frame messages={[...messages, { sender: 'user', content: 'Sent.' }]} />)

			await waitFor(() => atEnd(transcript, 'Sent.'), { timeout: FOLLOW })

			// It stays landed once the new row has measured.
			expect(await settledValue(() => distanceFromEnd(transcript))).toBeLessThanOrEqual(1)
		},
	)

	it('takes the reader to the end when their message and its reply arrive in one commit', async () => {
		const messages = history(200)

		const { rerender, transcript } = await mountAtEnd(messages)

		await scrollTo(transcript, transcript.scrollTop - 1_000)

		expect(distanceFromEnd(transcript)).toBeGreaterThan(HEIGHT)

		// A transport that resolves at once lands the reply beside the message.
		rerender(
			<Frame
				messages={[
					...messages,
					{ id: 'sent', sender: 'user', content: 'Sent.' },
					{ id: 'reply', sender: 'assistant', content: 'Reply.' },
				]}
			/>,
		)

		await waitFor(() => atEnd(transcript, 'Reply.'), { timeout: FOLLOW })
	})

	it('glides, not jumps, when a reader at the end sends a message', async () => {
		const messages = history(200)

		const { rerender, transcript } = await mountAtEnd(messages)

		const start = transcript.scrollTop

		const offsets: number[] = []

		let sampling = true

		const sample = () => {
			offsets.push(transcript.scrollTop)

			if (sampling) requestAnimationFrame(sample)
		}

		requestAnimationFrame(sample)

		// A failed wait below skips the stop, and the loop then runs on into the
		// next cases of the page.
		onTestFinished(() => {
			sampling = false
		})

		// Tall enough that a smooth travel takes more than one frame.
		rerender(
			<Frame
				messages={[
					...messages,
					{ id: 'sent', sender: 'user', content: `Sent. ${filler(4).repeat(3)}` },
				]}
			/>,
		)

		await waitFor(() => atEnd(transcript, 'Sent.'), { timeout: FOLLOW })

		sampling = false

		expect(hasIntermediate(offsets, start, transcript.scrollTop)).toBe(true)
	})

	// The glide to the reader's message is not at the end, so a rule that read
	// the position would not follow the reply that opens on the way.
	it('follows a reply that opens and grows while the glide to the sent message runs', async () => {
		const messages = history(200)

		const { rerender, transcript } = await mountAtEnd(messages)

		const sent = [
			...messages,
			{ id: 'sent', sender: 'user' as const, content: `Sent. ${filler(4).repeat(3)}` },
		]

		rerender(<Frame messages={sent} />)

		await frames(2)

		for (const text of ['Reply.', `Reply. ${filler(2)}`, `Reply. ${filler(4).repeat(2)}`]) {
			rerender(<Frame messages={[...sent, { id: 'reply', sender: 'assistant', content: text }]} />)

			await frames(2)
		}

		await waitFor(() => atEnd(transcript, 'Reply.'), { timeout: FOLLOW })

		expect(await settledValue(() => distanceFromEnd(transcript))).toBeLessThanOrEqual(1)
	})

	it.each([
		['with a reply', 1],
		['with no reply', 0],
	])(
		'leaves a reader who scrolled up where they are when a switch from a version %s shows more turns',
		async (_, replies) => {
			const start = history(20)

			const turns = history(30).slice(20)

			// The first message after the start has two versions. The older version has
			// nine turns below it. A newer version with no reply is the last row.
			const older = turns as [ChatMessageData, ...ChatMessageData[]]

			const newer = [
				{ id: 'newer', sender: 'user' as const, content: 'The edited question.' },
				{ id: 'newer-reply', sender: 'assistant' as const, content: 'Its reply.' },
			].slice(0, 1 + replies)

			const ids = [older[0].id as string, 'newer']

			function Versions() {
				const [first, setFirst] = useState(false)

				return (
					<div className="flex flex-col" style={{ height: HEIGHT, width: 480 }}>
						<ChatTranscript
							messages={[...start, ...(first ? older : newer)]}
							branches={{ [ids[first ? 0 : 1] as string]: { index: first ? 0 : 1, ids } }}
							onBranchChange={() => setFirst(true)}
						/>
					</div>
				)
			}

			const { container } = renderUI(<Versions />)

			const transcript = getTranscript(container)

			await landed(transcript)

			await scrollTo(transcript, transcript.scrollTop - 100)

			const previous = present(
				container.querySelector<HTMLElement>('[aria-label="Previous version"]'),
				'the switcher',
			)

			const reading = await settledValue(() => transcript.scrollTop, { frames: 3 })

			previous.click()

			const after = await settledValue(() => transcript.scrollTop, { frames: 3 })

			expect(transcript).toHaveTextContent('Message 29.')

			expect(Math.abs(after - reading)).toBeLessThanOrEqual(1)
		},
	)

	it('lets the reader drag a selection past the top edge, and holds the end through a press on a row', async () => {
		const messages = history(60)

		const { container } = renderUI(
			<>
				<p style={{ height: 80 }}>Above the transcript</p>
				<Frame messages={messages} />
			</>,
		)

		const transcript = getTranscript(container)

		await landed(transcript)

		onTestFinished(async () => {
			await commands.releasePointer()

			getSelection()?.removeAllRanges()
		})

		await commands.pressPointer('[data-slot="chat-message"]:last-child p')

		// The press alone moves nothing, so the pin still holds the end.
		transcript.scrollTop -= 100

		await waitFor(() => expect(distanceFromEnd(transcript)).toBeLessThanOrEqual(1))

		// Chromium starts the scroll of a drag only when the first move is in the
		// transcript. It then scrolls while the pointer is above it.
		await userEvent.hover(page.getByText(/^Message 59/), { position: { x: 5, y: 5 } })

		await userEvent.hover(page.getByText('Above the transcript'))

		await waitFor(() => expect(distanceFromEnd(transcript)).toBeGreaterThan(HEIGHT))
	})

	// The virtualizer corrects the offset as rows measure, and on iOS it applies
	// some corrections late, as a jump. Such a move is not the reader's.
	it('keeps the pin through a move toward the start that the reader did not make', async () => {
		const messages = history(200)

		const { container, rerender } = renderUI(<Frame messages={messages} />)

		const transcript = getTranscript(container)

		await landed(transcript)

		transcript.scrollTop -= 200

		await waitFor(() => expect(distanceFromEnd(transcript)).toBeLessThanOrEqual(1))

		expect(container.querySelector('[data-slot="chat-transcript-newest"]')).toBeNull()

		rerender(
			<Frame messages={[...messages, { id: 'late', sender: 'assistant', content: 'Late.' }]} />,
		)

		await waitFor(() => atEnd(transcript, 'Late.'), { timeout: FOLLOW })
	})

	// On iOS, the virtualizer holds back its corrections while the scroll moves.
	// A row that grows during the follow of a new row then leaves the end below
	// the view, and the virtualizer does not see the transcript at its end again.
	it('keeps the pin while a reply streams on iOS', async () => {
		vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IOS_USER_AGENT)

		_resetIOSDetectionForTests()

		// The setup restores the user agent. The virtualizer then reads it again.
		onTestFinished(_resetIOSDetectionForTests)

		const messages = history(20)

		const { container, rerender } = renderUI(<Frame messages={messages} streaming />)

		const transcript = getTranscript(container)

		await landed(transcript)

		const reply = (words: number) => [
			...messages,
			{ id: 'reply', sender: 'assistant' as const, content: `Reply. ${filler(4).repeat(words)}` },
		]

		for (let words = 1; words <= 12; words++) {
			rerender(<Frame messages={reply(words)} streaming />)

			await frames(4)
		}

		await waitFor(() => atEnd(transcript, 'Reply.'), { timeout: FOLLOW })
	})

	// On iOS, the virtualizer holds back its corrections while a touch controls
	// the scroller, and it renders the rows shifted by the held move. A step that
	// a tap opens or closes changes the height of its row. A transcript that does
	// not scroll has no offset to move to, so its rows must stay still.
	it('keeps the rows still while a tap opens and closes a step on iOS', async () => {
		vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(IOS_USER_AGENT)

		_resetIOSDetectionForTests()

		onTestFinished(_resetIOSDetectionForTests)

		const messages: ChatMessageData[] = [
			{ id: 'question', sender: 'user', content: 'Which shipments are late?' },
			{
				id: 'answer',
				sender: 'assistant',
				content: [
					{
						kind: 'tool',
						id: 'step',
						label: 'Filter shipments',
						status: 'done',
						detail:
							'Matched **12** of 240 shipments.\n\n- Route 12: 5\n- Route 30: 4\n- Route 41: 3',
					},
					{ kind: 'text', id: 'text', text: 'Twelve are late.' },
				],
			},
		]

		// No height, so the transcript grows with its rows and does not scroll.
		const { container } = renderUI(
			<div className="flex flex-col" style={{ width: 480 }}>
				<ChatTranscript messages={messages} />
			</div>,
		)

		const transcript = getTranscript(container)

		await waitFor(() => expect(getRows(transcript)).toHaveLength(2))

		const trigger = transcript.querySelector<HTMLElement>('[data-slot="collapse-trigger"]')

		if (!trigger) throw new Error('step trigger not found')

		// The distance from the top of the transcript to its first row.
		const shift = () =>
			(getRows(transcript)[0]?.getBoundingClientRect().top ?? Number.NaN) -
			transcript.getBoundingClientRect().top

		const shifts: number[] = []

		// The touch stays down until the row is at rest, so the virtualizer holds
		// each correction of the toggle. Each frame records where the first row is.
		const tap = async () => {
			transcript.dispatchEvent(new TouchEvent('touchstart', { bubbles: true }))

			trigger.click()

			await settledValue(
				() => {
					shifts.push(shift())

					return getRows(transcript)[1]?.offsetHeight
				},
				{ frames: 10 },
			)

			transcript.dispatchEvent(new TouchEvent('touchend', { bubbles: true }))
		}

		await tap()

		expect(trigger).toBeExpanded()

		await tap()

		expect(trigger).toBeCollapsed()

		expect(Math.max(...shifts.map(Math.abs))).toBeLessThanOrEqual(1)
	})

	// A shorter viewport moves the end down, and the browser sends no `scroll`
	// event for it. A composer that grows a line does that.
	it('keeps the pin when the viewport gets shorter', async () => {
		const messages = history(200)

		const { container, rerender } = renderUI(<Frame messages={messages} />)

		const transcript = getTranscript(container)

		await landed(transcript)

		rerender(<Frame messages={messages} height={HEIGHT - 120} />)

		await waitFor(() => expect(distanceFromEnd(transcript)).toBeLessThanOrEqual(1))

		expect(container.querySelector('[data-slot="chat-transcript-newest"]')).toBeNull()
	})

	it('scrolls only on the block axis', async () => {
		const { transcript } = await mountAtEnd(history(40))

		expect(getComputedStyle(transcript).overflowX).toBe('hidden')
	})
})

describe('the button that goes to the newest message', () => {
	const getNewest = (container: HTMLElement) =>
		container.querySelector<HTMLElement>('[data-slot="chat-transcript-newest"] button')

	it('gives the transcript a tab stop while it overflows', async () => {
		const { transcript } = await mountAtEnd(history(40))

		expect(transcript.tabIndex).toBe(0)
	})

	it('shows only while the reader is away from the end, and takes them back', async () => {
		const { container, transcript } = await mountAtEnd(history(200))

		expect(getNewest(container)).toBeNull()

		await scrollTo(transcript, transcript.scrollTop - 1_000)

		await waitFor(() => expect(getNewest(container)).not.toBeNull())

		const button = getNewest(container)

		expect(button).toHaveAccessibleName('Go to the newest message')

		button?.click()

		await waitFor(() => atEnd(transcript, 'Message 199.'), { timeout: FOLLOW })

		expect(getNewest(container)).toBeNull()

		// The button left as the glide started, so the focus is on the transcript.
		expect(transcript).toHaveFocus()
	})

	it('hides at once when the reader scrolls back to the end', async () => {
		const { container, transcript } = await mountAtEnd(history(200))

		const end = transcript.scrollTop

		// A short way, so the rows in the window stay the same.
		await scrollTo(transcript, end - 5)

		await waitFor(() => expect(getNewest(container)).not.toBeNull())

		await scrollTo(transcript, end)

		// It hides on the scroll event that reaches the end, before the scroll ends.
		expect(getNewest(container)).toBeNull()
	})

	// A branch switch can leave a reply too short to overflow. The browser then
	// clamps the scroll to the end, and iOS sends no `scroll` event for that.
	it('hides when the messages no longer overflow', async () => {
		const turn = (reply: string): ChatMessageData[] => [
			{ id: 'ask', sender: 'user', content: 'How are late stops trending?' },
			{ id: 'reply', sender: 'assistant', content: reply },
		]

		const { container, transcript, rerender } = await mountAtEnd(turn(filler(4).repeat(12)))

		await scrollTo(transcript, 0)

		await waitFor(() => expect(getNewest(container)).not.toBeNull())

		const mute = (event: Event) => event.stopImmediatePropagation()

		window.addEventListener('scroll', mute, true)

		onTestFinished(() => window.removeEventListener('scroll', mute, true))

		rerender(<Frame messages={turn('Late stops rose.')} />)

		await waitFor(() => expect(transcript.scrollHeight).toBe(transcript.clientHeight))

		await waitFor(() => expect(getNewest(container)).toBeNull())
	})

	it('stays hidden while the transcript follows a new row', async () => {
		const messages = history(200)

		const { container, rerender } = renderUI(<Frame messages={messages} />)

		const transcript = getTranscript(container)

		// The follow acts only when the window knows that the reader sits at the end.
		await landed(transcript)

		let shown = false

		let sampling = true

		const sample = () => {
			if (getNewest(container)) shown = true

			if (sampling) requestAnimationFrame(sample)
		}

		requestAnimationFrame(sample)

		onTestFinished(() => {
			sampling = false
		})

		rerender(
			<Frame
				messages={[
					...messages,
					{ id: 'late', sender: 'assistant', content: `Late. ${filler(4).repeat(3)}` },
				]}
			/>,
		)

		await waitFor(() => atEnd(transcript, 'Late.'), { timeout: FOLLOW })

		sampling = false

		expect(shown).toBe(false)
	})
})

describe('an embed under the window', () => {
	const drawn: ChatEmbedRenderer = () => <div data-testid="view" style={{ height: 120 }} />

	const renderers = { view: drawn }

	/** A long transcript with one view near its top. */
	const withView = (): ChatMessageData[] => {
		const messages = history(200)

		messages[1] = {
			id: 'm-1',
			sender: 'assistant',
			content: [
				{ kind: 'text', id: 't', text: 'Here is the trend.' },
				{ kind: 'embed', id: 'e', name: 'view', data: null, height: 120 },
			],
		}

		return messages
	}

	/** Records each time a held-back embed enters the DOM or turns deferred. */
	function watchDeferral(root: HTMLElement) {
		let seen = 0

		const observer = new MutationObserver((records) => {
			for (const record of records) {
				const target = record.target as HTMLElement

				if (
					record.type === 'attributes' &&
					target.matches('[data-slot="chat-embed"][data-deferred]')
				) {
					seen++
				}

				for (const node of Array.from(record.addedNodes)) {
					if (!(node instanceof HTMLElement)) continue

					if (
						node.matches('[data-slot="chat-embed"][data-deferred]') ||
						node.querySelector('[data-slot="chat-embed"][data-deferred]')
					) {
						seen++
					}
				}
			}
		})

		observer.observe(root, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ['data-deferred'],
		})

		return {
			take: () => {
				const count = seen

				seen = 0

				return count
			},
			stop: () => observer.disconnect(),
		}
	}

	it('does not defer a second time after its row scrolls out and back', async () => {
		const { container } = renderUI(
			<ChatEmbedProvider renderers={renderers}>
				<Frame messages={withView()} />
			</ChatEmbedProvider>,
		)

		const transcript = getTranscript(container)

		// The window places its rows for the offset it knows, so it must know the pin.
		await landed(transcript)

		// Pinned to the end, the row with the view is outside the window.
		expect(container.querySelector('[data-slot="chat-embed"]')).toBeNull()

		const deferral = watchDeferral(transcript)

		// The first visit defers, then draws. This is the control for the watcher.
		await scrollTo(transcript, 0)

		await waitFor(() => expect(container.querySelector('[data-testid="view"]')).not.toBeNull())

		expect(deferral.take()).toBeGreaterThan(0)

		// Out of the window: the row, and the view in it, unmount.
		await scrollTo(transcript, transcript.scrollHeight)

		await waitFor(() => expect(container.querySelector('[data-slot="chat-embed"]')).toBeNull())

		deferral.take()

		// Back again: the view draws in the commit that mounts its row.
		await scrollTo(transcript, 0)

		await waitFor(() => expect(container.querySelector('[data-testid="view"]')).not.toBeNull())

		expect(deferral.take()).toBe(0)

		deferral.stop()
	})
})
