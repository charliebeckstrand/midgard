import { describe, expect, it } from 'vitest'
import { ChatActivity } from '../../modules/chat'
import { present, renderUI, screen } from '../helpers'

/**
 * The icon of a thing that the work touched stays on the line of its name.
 *
 * A line wrapped between the icon and the name, so the icon of a file ended
 * one line and the name started the next. The test sweeps the width of the
 * log over each place where the line can break, and checks that the icon
 * sits on the first line of the name. The icon also takes the color of the
 * name, so the two read as one thing.
 *
 * Rides the real browser because the claim is a layout one: jsdom has no
 * layout. WebKit broke the line at the icon after Chromium held it, so the
 * claim needs each engine.
 */
describe('the icon of a ref in a chat activity (real browser)', () => {
	it('wraps with the start of the name', () => {
		const { container } = renderUI(
			<div>
				<ChatActivity
					events={[
						{
							id: 'lint',
							actor: 'Linter',
							text: ['checked ', { kind: 'ref', icon: 'file', label: 'alerts.ts' }, ' twice'],
							timestamp: '9:13 AM',
						},
					]}
				/>
			</div>,
		)

		const host = present(container.firstElementChild as HTMLElement | null, 'the host')

		const icon = present(container.querySelector('svg'), 'the icon of the ref')

		// The text of the name, as one range, so the check does not read the markup
		// around it. The name has no break, so its box is one line.
		const name = document.createRange()

		const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)

		while (walker.nextNode())
			if (walker.currentNode.textContent === 'alerts.ts')
				name.selectNodeContents(walker.currentNode)

		for (let width = 160; width <= 360; width += 2) {
			host.style.width = `${width}px`

			const line = name.getBoundingClientRect()

			const mark = icon.getBoundingClientRect()

			expect(mark.top, `at ${width}px`).toBeGreaterThanOrEqual(line.top - 4)

			expect(mark.bottom, `at ${width}px`).toBeLessThanOrEqual(line.bottom + 4)
		}
	})

	it('leaves the joiner after the icon out of a copy of the line', () => {
		const { container } = renderUI(
			<ChatActivity
				events={[
					{
						id: 'lint',
						actor: 'Linter',
						text: ['checked ', { kind: 'ref', icon: 'file', label: 'alerts.ts' }, ' twice'],
					},
				]}
			/>,
		)

		const range = document.createRange()

		range.selectNodeContents(container)

		const selection = getSelection()

		if (selection === null) throw new Error('The page has no selection.')

		selection.removeAllRanges()

		selection.addRange(range)

		const copy = selection.toString()

		selection.removeAllRanges()

		expect(copy).toContain('alerts.ts')

		expect(copy).not.toContain('\u2060')
	})

	it('takes the ink of the name', () => {
		const { container } = renderUI(
			<ChatActivity
				events={[
					{
						id: 'lint',
						actor: 'Linter',
						text: ['checked ', { kind: 'ref', icon: 'file', label: 'alerts.ts' }],
					},
				]}
			/>,
		)

		const icon = present(container.querySelector('svg'), 'the icon of the ref')

		const name = screen.getByText('alerts.ts')

		expect(getComputedStyle(icon).color).toBe(getComputedStyle(name).color)
	})
})

/**
 * The result of a step, such as `3 of 40 failed`, goes to the next line as one
 * piece. The words of a result wrapped one by one, so a result started on one
 * line and ended on the next. The test sweeps the width of the log, and checks
 * that the result holds one line box at each width.
 */
describe('the result of a step in a chat activity (real browser)', () => {
	it('wraps as one piece', () => {
		const { container } = renderUI(
			<div>
				<ChatActivity
					events={[
						{
							id: 'test',
							actor: 'Builder',
							text: [
								'ran the tests ',
								{ kind: 'result', status: 'failed', label: '3 of 40 failed' },
							],
							timestamp: '9:08 AM',
						},
					]}
				/>
			</div>,
		)

		const host = present(container.firstElementChild as HTMLElement | null, 'the host')

		const result = present(
			[...container.querySelectorAll('span')].find((span) => span.textContent === '3 of 40 failed'),
			'the result',
		)

		for (let width = 200; width <= 400; width += 2) {
			host.style.width = `${width}px`

			expect(result.getClientRects(), `at ${width}px`).toHaveLength(1)
		}
	})
})
