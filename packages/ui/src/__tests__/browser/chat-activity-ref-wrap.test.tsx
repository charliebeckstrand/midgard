import { describe, expect, it } from 'vitest'
import { ChatActivity } from '../../modules/chat'
import { renderUI } from '../helpers'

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
 * layout.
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

		const host = container.firstElementChild as HTMLElement

		const icon = container.querySelector('svg') as SVGElement

		// The text of the name, as one range, so the check does not read the markup
		// around it.
		const name = document.createRange()

		const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)

		while (walker.nextNode())
			if (walker.currentNode.textContent === 'alerts.ts')
				name.selectNodeContents(walker.currentNode)

		for (let width = 160; width <= 360; width += 2) {
			host.style.width = `${width}px`

			const line = name.getClientRects()[0] as DOMRect

			const mark = icon.getBoundingClientRect()

			expect(mark.top, `at ${width}px`).toBeGreaterThanOrEqual(line.top - 4)

			expect(mark.bottom, `at ${width}px`).toBeLessThanOrEqual(line.bottom + 4)
		}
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

		const icon = container.querySelector('svg') as SVGElement

		const name = icon.nextElementSibling as Element

		expect(getComputedStyle(icon).color).toBe(getComputedStyle(name).color)
	})
})
