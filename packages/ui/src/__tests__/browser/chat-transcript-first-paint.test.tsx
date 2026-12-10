import { describe, expect, it } from 'vitest'
import type { ChatMessageData } from '../../modules/chat'
import { ChatTranscript } from '../../modules/chat'
import { attach, frames, getSlot, present, waitFor } from '../helpers'
import { hydrate, serverMarkup } from '../helpers/hydrate'

/**
 * The first paint of a transcript, in each engine.
 *
 * The server paint holds the newest rows and no window. Until the window
 * measures, the transcript is a reversed flex column, so the browser opens it
 * at its end. The hydration then pins the window to the end. No frame between
 * the two shows another place.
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

describe('the first paint of a transcript', () => {
	it.each([
		{ name: 'rows shorter than the view', messages: history(60), newest: 'Message 59.' },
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
})
