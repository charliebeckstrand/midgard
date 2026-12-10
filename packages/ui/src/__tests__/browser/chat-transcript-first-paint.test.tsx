import { describe, expect, it } from 'vitest'
import type { ChatMessageData } from '../../modules/chat'
import { ChatTranscript } from '../../modules/chat'
import { attach, frames, getSlot, present, waitFor } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

/**
 * The first paint of a transcript. Firefox and WebKit run it too
 * (`FIRST_PAINT_FILES` of `vitest.browser.config.ts`).
 *
 * The server paint holds the newest rows and no window. In the mount render,
 * the transcript is a reversed flex column, so the browser opens it at its end.
 * The commit after it pins the transcript to the end, or keeps the place that
 * the reader scrolled to. No frame between the two shows another place.
 */

/** The height of the transcript's frame, in pixels. */
const HEIGHT = 300

const history = (count: number): ChatMessageData[] =>
	Array.from({ length: count }, (_, index) => ({
		id: `m-${index}`,
		sender: index % 2 === 0 ? ('user' as const) : ('assistant' as const),
		content: `Message ${index}. ${'late stops rose '.repeat(1 + (index % 5) * 6)}`,
	}))

function Frame({ messages }: { messages: ChatMessageData[] }) {
	return (
		<div className="flex flex-col" style={{ height: HEIGHT, width: 480 }}>
			<ChatTranscript messages={messages} />
		</div>
	)
}

/** How far the end of the row that holds `text` sits from the end of the view, in pixels. */
function endOffset(container: HTMLElement, text: string) {
	const transcript = getSlot(container, 'chat-transcript')

	const row = present(
		[...transcript.querySelectorAll<HTMLElement>('[data-slot="chat-message"]')].find((candidate) =>
			candidate.textContent?.includes(text),
		),
		`row of ${text}`,
	)

	return Math.round(row.getBoundingClientRect().bottom - transcript.getBoundingClientRect().bottom)
}

/** The room below the last row (`kokkaku.chat.room.end`). */
const ROOM = 4

/** How far the start of the first row sits from the start of the view, in pixels. */
function startOffset(container: HTMLElement) {
	const transcript = getSlot(container, 'chat-transcript')

	const row = getSlot(transcript, 'chat-message')

	return Math.round(row.getBoundingClientRect().top - transcript.getBoundingClientRect().top)
}

describe('the first paint of a transcript', () => {
	it('keeps rows that do not fill the view at its start through the hydration', async () => {
		const frame = <Frame messages={history(2)} />

		const container = attach(serverMarkup(frame))

		const painted = startOffset(container)

		// The first row starts at the start of the view.
		expect(painted).toBe(0)

		hydrate(container, frame)

		const offsets: number[] = []

		for (let count = 0; count < 12; count++) {
			await frames(1)

			offsets.push(startOffset(container))
		}

		expect(offsets).toEqual(offsets.map(() => painted))
	})

	it.each([
		{ name: 'rows shorter than the view', messages: history(60), newest: 'Message 59.' },
		{ name: 'a window over more than 100 rows', messages: history(150), newest: 'Message 149.' },
		{
			name: 'a newest row taller than the view',
			messages: [
				...history(60),
				{
					id: 'tall',
					sender: 'assistant' as const,
					content: `Tall. ${'late stops rose '.repeat(120)}`,
				},
			],
			newest: 'Tall.',
		},
	])(
		'opens at its end with $name, and stays there through the hydration',
		async ({ messages, newest }) => {
			const frame = <Frame messages={messages} />

			const container = attach(serverMarkup(frame))

			expect(endOffset(container, newest)).toBe(-ROOM)

			const { onRecoverableError } = hydrate(container, frame)

			expect(onRecoverableError).not.toHaveBeenCalled()

			// Each painted frame of the hydration shows the end of the newest row.
			const offsets: number[] = []

			for (let count = 0; count < 12; count++) {
				await frames(1)

				offsets.push(endOffset(container, newest))
			}

			expect(offsets).toEqual(offsets.map(() => -ROOM))

			await waitFor(() => {
				expect(container.querySelector('[data-initial-target]')).toBeNull()
			})
		},
	)

	it('keeps the rows of the server paint through the hydration of a window', async () => {
		const frame = <Frame messages={history(150)} />

		const container = attach(serverMarkup(frame))

		const painted = [...container.querySelectorAll('[data-slot="chat-message"]')]

		hydrate(container, frame)

		await waitFor(() => {
			expect(container.querySelector('[data-initial-target]')).toBeNull()
		})

		await frames(2)

		for (const row of painted) expect(row.isConnected).toBe(true)
	})

	it.each([
		{ name: 'a transcript', messages: history(60) },
		{ name: 'a window', messages: history(150) },
	])('keeps a scroll that the reader made before the hydration of $name', async ({ messages }) => {
		const frame = <Frame messages={messages} />

		const container = attach(serverMarkup(frame))

		const transcript = getSlot(container, 'chat-transcript')

		// The reversed column counts its offset down from 0 at the end.
		transcript.scrollTop = -200

		const fromEnd = () => transcript.scrollHeight - transcript.clientHeight - transcript.scrollTop

		await frames(1)

		expect(-transcript.scrollTop).toBe(200)

		hydrate(container, frame)

		await waitFor(() => {
			expect(container.querySelector('[data-initial-target]')).toBeNull()
		})

		expect(Math.round(fromEnd())).toBe(200)

		// The reader moved away from the end, so the button to the newest message shows.
		await waitFor(() => {
			expect(container.querySelector('[data-slot="chat-transcript-newest"]')).not.toBeNull()
		})
	})
})
