import { describe, expect, it } from 'vitest'
import { ChatMessage } from '../../modules/chat'
import { getSlot, renderUI } from '../helpers'

const branch = { index: 1, ids: ['u1', 'u2'] }

/**
 * The "(edited)" label of a message is the last line of the bubble, at the start
 * of the line. The branch switcher stays below the bubble, on the side of the
 * speaker. The frame around the bubble holds the width cap of the bubble, so a
 * message with no label keeps the width that it had before the frame.
 *
 * Rides the real browser because the claim is a layout one: jsdom has no
 * layout.
 */
describe('the "(edited)" label of a chat message (real browser)', () => {
	for (const sender of ['user', 'assistant'] as const) {
		it(`sits in the bubble, below the text, at the start of the line (${sender})`, () => {
			const { container } = renderUI(
				<div style={{ width: 600 }}>
					<ChatMessage sender={sender} edited branch={branch}>
						How are late stops trending this month?
					</ChatMessage>
				</div>,
			)

			const bubble = getSlot(container, 'chat-message-bubble').getBoundingClientRect()

			const text = getSlot(container, 'markdown').getBoundingClientRect()

			const label = getSlot(container, 'chat-message-edited').getBoundingClientRect()

			const switcher = getSlot(container, 'chat-message-branch').getBoundingClientRect()

			expect(label.top).toBeGreaterThanOrEqual(text.bottom)

			expect(label.bottom).toBeLessThanOrEqual(bubble.bottom)

			expect(label.left).toBeCloseTo(text.left, 0)

			expect(switcher.top).toBeGreaterThanOrEqual(bubble.bottom)

			// The switcher stays on the side of the speaker.
			if (sender === 'user') expect(switcher.right).toBeCloseTo(bubble.right, 0)
			else expect(switcher.left).toBeCloseTo(bubble.left, 0)
		})
	}

	it('keeps the bubble on the side of the speaker when the row is wider than the bubble', () => {
		const { container } = renderUI(
			<div style={{ width: 600 }}>
				<ChatMessage sender="user" edited branch={branch}>
					Hi
				</ChatMessage>
			</div>,
		)

		const message = getSlot(container, 'chat-message').getBoundingClientRect()

		const bubble = getSlot(container, 'chat-message-bubble').getBoundingClientRect()

		expect(bubble.right).toBeCloseTo(message.right, 0)
	})

	for (const sender of ['user', 'assistant'] as const) {
		it(`keeps the width cap of the bubble at 85% of the message (${sender})`, () => {
			const { container } = renderUI(
				<div style={{ width: 600 }}>
					<ChatMessage sender={sender} edited>
						{'Late stops rose across the week. '.repeat(8)}
					</ChatMessage>
				</div>,
			)

			const bubble = getSlot(container, 'chat-message-bubble').getBoundingClientRect()

			expect(bubble.width).toBeCloseTo(600 * 0.85, 0)
		})
	}
})
