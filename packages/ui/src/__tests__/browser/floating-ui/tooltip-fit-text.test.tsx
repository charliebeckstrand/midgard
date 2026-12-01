import { describe, expect, it } from 'vitest'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../../components/tooltip'
import { renderUI, screen } from '../../helpers'

/**
 * The width of a Tooltip that wraps its text, against the real floating
 * engine. A box that wraps at its max-width keeps that width, and leaves an
 * empty band at the end of the lines. The bubble must be only as wide as its
 * longest line, plus its padding and its border. This project mocks Motion, so
 * the panel has no entrance scale.
 */

const TEXT = 'Double-click a cell or click the pencil to edit its row.'

/** The right edge of the longest line, and the content box of the panel. @internal */
function measure(panel: HTMLElement) {
	const range = document.createRange()

	range.selectNodeContents(panel)

	const lines = [...range.getClientRects()].filter((line) => line.width > 0)

	const box = panel.getBoundingClientRect()

	const style = getComputedStyle(panel)

	const inset = Number.parseFloat(style.paddingRight) + Number.parseFloat(style.borderRightWidth)

	return {
		rows: new Set(lines.map((line) => Math.round(line.top))).size,
		lineEnd: Math.max(...lines.map((line) => line.right)),
		contentEnd: box.right - inset,
		width: box.width,
	}
}

describe('Tooltip text fit (real browser)', () => {
	it('makes a wrapped bubble as wide as its longest line', async () => {
		renderUI(
			<Tooltip delay={0} open>
				<TooltipTrigger>
					<button type="button">Help</button>
				</TooltipTrigger>
				<TooltipContent>{TEXT}</TooltipContent>
			</Tooltip>,
		)

		const panel = (await screen.findByText(TEXT)) as HTMLElement

		const { rows, lineEnd, contentEnd, width } = measure(panel)

		// The text wraps at the max-width (`max-w-sm`, 384px)…
		expect(rows).toBe(2)

		expect(width).toBeLessThan(384)

		// …and the content box ends at the longest line, in the 1px of the rounding.
		expect(contentEnd - lineEnd).toBeGreaterThanOrEqual(0)

		expect(contentEnd - lineEnd).toBeLessThan(1)
	})

	it('keeps a single line at its own width', async () => {
		renderUI(
			<Tooltip delay={0} open>
				<TooltipTrigger>
					<button type="button">Help</button>
				</TooltipTrigger>
				<TooltipContent>Edit</TooltipContent>
			</Tooltip>,
		)

		const panel = (await screen.findByText('Edit')) as HTMLElement

		const { rows } = measure(panel)

		expect(rows).toBe(1)

		expect(panel.parentElement?.style.width).toBe('')
	})
})
