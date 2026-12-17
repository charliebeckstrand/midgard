import { describe, expect, it } from 'vitest'
import { Markdown } from '../../components/markdown'
import { ChatMessage } from '../../modules/chat'
import { getSlot, renderUI } from '../helpers'

const url = `https://example.com/${'a'.repeat(200)}`

/**
 * Markdown with a word that is wider than its line, such as a URL or a hash in
 * a code span, stays inside a narrow host, and a wide table scrolls in its own
 * box.
 *
 * The prose breaks such a word with `overflow-wrap: anywhere`, as a chat bubble
 * does. With `break-word`, the word still sets the min-content width, so in a
 * flex or grid host the prose grows to the full word. A table keeps
 * `break-word`, so its columns do not shrink to one character, and its scroll
 * box has no min-content width of its own, so the table does not widen the
 * prose or a chat bubble.
 *
 * Rides the real browser because the claim is a layout one: jsdom has no
 * layout.
 */
describe('Markdown: a long word (real browser)', () => {
	for (const host of ['block', 'flex', 'grid'] as const) {
		it(`stays inside a narrow ${host} host`, () => {
			const { container } = renderUI(
				<div style={{ width: 240, display: host }}>
					<Markdown>{`See ${url} and \`${'0f'.repeat(60)}\`.`}</Markdown>
				</div>,
			)

			const prose = getSlot(container, 'markdown')

			expect(prose.getBoundingClientRect().width).toBeLessThanOrEqual(240)

			expect(prose.scrollWidth).toBeLessThanOrEqual(240)
		})
	}

	const table = `| Link | Note |\n|---|---|\n| ${url} | Some words |`

	for (const host of ['block', 'flex', 'grid'] as const) {
		it(`scrolls a table with a long word in its own box, in a narrow ${host} host`, () => {
			const { container } = renderUI(
				<div style={{ width: 240, display: host }}>
					<Markdown>{table}</Markdown>
				</div>,
			)

			const box = container.querySelector('table')?.parentElement as HTMLElement

			expect(getSlot(container, 'markdown').getBoundingClientRect().width).toBeLessThanOrEqual(240)

			expect(box.scrollWidth).toBeGreaterThan(box.clientWidth)
		})

		it(`scrolls a table with a long word in a chat bubble, in a narrow ${host} host`, () => {
			const { container } = renderUI(
				<div style={{ width: 240, display: host }}>
					<ChatMessage sender="assistant">{table}</ChatMessage>
				</div>,
			)

			const box = container.querySelector('table')?.parentElement as HTMLElement

			expect(
				getSlot(container, 'chat-message-bubble').getBoundingClientRect().width,
			).toBeLessThanOrEqual(240)

			expect(box.scrollWidth).toBeGreaterThan(box.clientWidth)
		})
	}
})
